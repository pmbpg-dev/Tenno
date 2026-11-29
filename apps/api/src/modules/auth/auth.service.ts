import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, PlanType, Role, SellerStatus, SubscriptionStatus, User, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHmac, randomBytes, randomUUID } from 'crypto';
import { AppException } from '../../common/app.exception';
import { getEnv } from '../../config/env';
import { normalizePhone } from '../../common/utils/phone';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface PublicUser {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  sellerStatus: SellerStatus | null;
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  name: u.name,
  phone: u.phone,
  email: u.email,
  role: u.role,
  sellerStatus: u.sellerStatus,
});

@Injectable()
export class AuthService {
  private readonly env = getEnv();
  // Used to keep login timing similar whether or not the account exists.
  private readonly dummyHash = argon2.hash('tenno-timing-equaliser', { type: argon2.argon2id });

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto, userAgent?: string): Promise<AuthResult> {
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    const isSeller = dto.role === Role.SELLER;

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name: dto.name,
            phone: dto.phone,
            email: dto.email,
            passwordHash,
            role: dto.role,
            ...(isSeller ? { sellerStatus: SellerStatus.PENDING } : {}),
          },
        });

        if (isSeller) {
          const trialPlan = await tx.plan.findUnique({ where: { type: PlanType.TRIAL } });
          if (!trialPlan) throw new AppException(500, 'PLANS_NOT_SEEDED', 'Subscription plans are not configured');
          // Dates stay null: the trial clock starts when an admin approves the seller.
          await tx.subscription.create({
            data: { userId: created.id, planId: trialPlan.id, status: SubscriptionStatus.TRIAL },
          });
        }
        return created;
      });

      return this.issueTokens(user, randomUUID(), userAgent);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppException(409, 'ALREADY_REGISTERED', 'An account with this phone or email already exists');
      }
      throw err;
    }
  }

  async login(dto: LoginDto, userAgent?: string): Promise<AuthResult> {
    const id = dto.identifier.trim();
    const where = id.includes('@') ? { email: id.toLowerCase() } : { phone: normalizePhone(id) };
    const user = await this.prisma.user.findUnique({ where });

    const hash = user?.passwordHash ?? (await this.dummyHash);
    const valid = await argon2.verify(hash, dto.password).catch(() => false);
    if (!user || !valid) throw new AppException(401, 'INVALID_CREDENTIALS', 'Phone/email or password is incorrect');
    if (user.status !== UserStatus.ACTIVE) throw new AppException(403, 'ACCOUNT_SUSPENDED', 'This account is suspended');

    return this.issueTokens(user, randomUUID(), userAgent);
  }

  /** Rotates the refresh token. Presenting an already-used token revokes the whole login family. */
  async refresh(rawToken: string, userAgent?: string): Promise<AuthResult> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashToken(rawToken) },
      include: { user: true },
    });
    if (!record) throw new AppException(401, 'INVALID_REFRESH_TOKEN', 'Session is no longer valid');

    if (record.revokedAt) {
      await this.revokeFamily(record.familyId);
      throw new AppException(401, 'REFRESH_TOKEN_REUSED', 'Session is no longer valid');
    }
    if (record.expiresAt <= new Date()) throw new AppException(401, 'REFRESH_TOKEN_EXPIRED', 'Session expired');
    if (record.user.status !== UserStatus.ACTIVE) {
      await this.revokeFamily(record.familyId);
      throw new AppException(403, 'ACCOUNT_SUSPENDED', 'This account is suspended');
    }

    // Atomic claim: only one concurrent request can flip revokedAt from null.
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) {
      await this.revokeFamily(record.familyId);
      throw new AppException(401, 'REFRESH_TOKEN_REUSED', 'Session is no longer valid');
    }
    return this.issueTokens(record.user, record.familyId, userAgent);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash: this.hashToken(rawToken) } });
    if (record) await this.revokeFamily(record.familyId);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppException(404, 'USER_NOT_FOUND', 'User not found');
    return toPublicUser(user);
  }

  private async issueTokens(user: User, familyId: string, userAgent?: string): Promise<AuthResult> {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id },
      { secret: this.env.JWT_SECRET, expiresIn: this.env.ACCESS_TOKEN_TTL_SECONDS },
    );
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        familyId,
        tokenHash: this.hashToken(refreshToken),
        userAgent: userAgent?.slice(0, 255),
        expiresAt: new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      },
    });
    return { user: toPublicUser(user), accessToken, refreshToken };
  }

  /** Only a keyed hash of the refresh token is stored, so a DB leak does not leak usable sessions. */
  private hashToken(raw: string): string {
    return createHmac('sha256', this.env.JWT_REFRESH_SECRET).update(raw).digest('hex');
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
