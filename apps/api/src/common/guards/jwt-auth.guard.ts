import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import { AppException } from '../app.exception';
import { AuthedRequest } from '../auth-user';
import { IS_PUBLIC } from '../decorators/public.decorator';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new AppException(401, 'UNAUTHORIZED', 'Authentication required');
    }

    let sub: string;
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, { secret: getEnv().JWT_SECRET });
      sub = payload.sub;
    } catch (err) {
      const expired = err instanceof Error && err.name === 'TokenExpiredError';
      throw new AppException(401, expired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN', 'Invalid or expired token');
    }

    // Role and status come from the database on every request, so suspensions and role changes apply immediately.
    const user = await this.prisma.user.findUnique({ where: { id: sub }, select: { id: true, role: true, status: true } });
    if (!user) throw new AppException(401, 'INVALID_TOKEN', 'Invalid or expired token');
    if (user.status !== UserStatus.ACTIVE) throw new AppException(403, 'ACCOUNT_SUSPENDED', 'This account is suspended');

    req.user = { id: user.id, role: user.role };
    return true;
  }
}
