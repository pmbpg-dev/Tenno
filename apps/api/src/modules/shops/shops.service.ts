import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AppException } from '../../common/app.exception';
import { paginate, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { ImageProcessorService } from '../uploads/image-processor.service';
import { StorageService } from '../uploads/storage.service';
import { CacheNS, CacheService } from '../cache/cache.service';
import { earliest } from '../cache/cache.ttl';
import { SellerAccessService } from './seller-access.service';
import { CreateShopDto } from './dto/create-shop.dto';
import { ListShopsQueryDto } from './dto/list-shops-query.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { hiddenReasons, publicShopWhere } from './visibility';

/** Explicit allow-list: public responses never expose ownerId, status flags or timestamps. */
export const PUBLIC_SHOP_SELECT = {
  id: true, slug: true, username: true, shopName: true, description: true, profileImage: true,
  coverImage: true, address: true, city: true, latitude: true, longitude: true, phone: true,
  instagramUrl: true, telegramUrl: true, whatsappNumber: true, workingHours: true, storeType: true,
} satisfies Prisma.ShopSelect;

/**
 * Deterministic discovery order. Premium first, then featured (admin-ordered), then everyone else
 * newest first, with id as the final tie-breaker. Normal stores are never hidden, only ranked lower.
 * Postgres sorts enums by declaration order (NORMAL < FEATURED < PREMIUM), hence "desc".
 */
export const SHOP_RANKING: Prisma.ShopOrderByWithRelationInput[] = [
  { storeType: 'desc' },
  { featuredOrder: { sort: 'asc', nulls: 'last' } },
  { createdAt: 'desc' },
  { id: 'asc' },
];

const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];

function validateWorkingHours(hours: Record<string, string> | undefined): void {
  if (!hours) return;
  const bad = Object.entries(hours).some(
    ([day, v]) => !DAYS.includes(day) || typeof v !== 'string' || v.length > 40,
  );
  if (bad) {
    throw new AppException(400, 'INVALID_WORKING_HOURS', `workingHours keys must be ${DAYS.join(', ')} with short text values`);
  }
}

function validateCoordinates(lat: number | null | undefined, lng: number | null | undefined): void {
  if ((lat == null) !== (lng == null)) {
    throw new AppException(400, 'INVALID_COORDINATES', 'latitude and longitude must be provided together');
  }
}

@Injectable()
export class ShopsService {
  private readonly logger = new Logger(ShopsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SellerAccessService,
    private readonly images: ImageProcessorService,
    private readonly storage: StorageService,
    private readonly cache: CacheService,
  ) {}

  // ───────── Seller (identity always comes from the token) ─────────

  async createForSeller(userId: string, dto: CreateShopDto) {
    await this.access.assertMayEdit(userId);
    validateWorkingHours(dto.workingHours);
    validateCoordinates(dto.latitude, dto.longitude);

    try {
      const { workingHours, ...rest } = dto;
      await this.prisma.shop.create({
        data: {
          ...rest,
          ownerId: userId,
          slug: dto.username,
          ...(workingHours ? { workingHours: workingHours as Prisma.InputJsonValue } : {}),
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const target = String(err.meta?.target ?? '');
        if (target.includes('ownerId')) throw new AppException(409, 'SHOP_ALREADY_EXISTS', 'You already have a store');
        throw new AppException(409, 'USERNAME_TAKEN', 'This username is already taken');
      }
      throw err;
    }
    return this.getMine(userId);
  }

  async getMine(userId: string) {
    const now = new Date();
    const shop = await this.prisma.shop.findUnique({
      where: { ownerId: userId },
      include: {
        owner: { select: { status: true, sellerStatus: true, subscription: { select: { status: true, endDate: true } } } },
      },
    });
    if (!shop || shop.deletedAt) throw new AppException(404, 'SHOP_NOT_FOUND', 'You have not created a store yet');

    const { owner, ownerId: _ownerId, ...data } = shop;
    const reasons = hiddenReasons(shop, now);
    return { ...data, sellerStatus: owner.sellerStatus, visibility: { isPubliclyVisible: reasons.length === 0, hiddenReasons: reasons } };
  }

  async updateMine(userId: string, dto: UpdateShopDto) {
    await this.access.assertMayEdit(userId);
    const existing = await this.prisma.shop.findUnique({ where: { ownerId: userId } });
    if (!existing || existing.deletedAt) throw new AppException(404, 'SHOP_NOT_FOUND', 'You have not created a store yet');

    // PartialType makes every field optional, and class-validator treats null as "absent". Required columns must
    // never become null, so refuse that here instead of letting the database raise a 500.
    const raw = dto as Record<string, unknown>;
    for (const field of ['shopName', 'address', 'phone']) {
      if (raw[field] === null) throw new AppException(400, 'REQUIRED_FIELD', `${field} cannot be empty`);
    }

    validateWorkingHours(dto.workingHours ?? undefined);
    // null means "clear this field"; undefined means "leave it alone". Check the coordinates as they will be AFTER the update.
    const lat = dto.latitude !== undefined ? dto.latitude : existing.latitude;
    const lng = dto.longitude !== undefined ? dto.longitude : existing.longitude;
    validateCoordinates(lat, lng);

    const { workingHours, ...rest } = dto;
    await this.prisma.shop.update({
      where: { id: existing.id }, // id comes from the ownerId lookup above, never from the client
      data: {
        ...rest,
        ...(workingHours === undefined ? {} : { workingHours: workingHours === null ? Prisma.DbNull : (workingHours as Prisma.InputJsonValue) }),
      },
    });
    return this.getMine(userId);
  }

  /** Replaces the shop's profile or cover image. The old object is deleted only after the new one is saved. */
  async setImage(userId: string, kind: 'PROFILE' | 'COVER', file: Express.Multer.File) {
    await this.access.assertMayEdit(userId);
    const shop = await this.prisma.shop.findUnique({ where: { ownerId: userId } });
    if (!shop || shop.deletedAt) throw new AppException(404, 'SHOP_NOT_FOUND', 'You have not created a store yet');

    const processed = await this.images.process(file.buffer, kind);
    const key = `shops/${shop.id}/${kind.toLowerCase()}-${randomUUID()}.webp`;
    const url = await this.storage.put(key, processed.buffer, 'image/webp');
    try {
      await this.prisma.shop.update({
        where: { id: shop.id },
        data: kind === 'PROFILE' ? { profileImage: url } : { coverImage: url },
      });
    } catch (err) {
      await this.storage.delete(key).catch(() => undefined); // do not leave an orphan behind
      throw err;
    }

    const previous = kind === 'PROFILE' ? shop.profileImage : shop.coverImage;
    const previousKey = previous ? this.storage.keyFromUrl(previous) : null;
    if (previousKey) {
      await this.storage.delete(previousKey).catch((e: unknown) => this.logger.warn(`Old image cleanup failed: ${String(e)}`));
    }
    return this.getMine(userId);
  }

  // ───────── Public ─────────

  /**
   * Public store list. Cached for up to 60s, but never longer than the soonest subscription expiry among the
   * stores shown, so a cached page can never display a store after it stops being visible. Admin/seller changes
   * invalidate it immediately (see @InvalidateCache on those handlers).
   */
  listPublic(query: ListShopsQueryDto) {
    return this.cache.getOrSet(CacheNS.SHOPS, `list:${query.page}:${query.limit}`, 60, async () => {
      const where = publicShopWhere(new Date());
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.shop.findMany({
          where, orderBy: SHOP_RANKING, skip: skipOf(query), take: query.limit,
          select: { ...PUBLIC_SHOP_SELECT, owner: { select: { subscription: { select: { endDate: true } } } } },
        }),
        this.prisma.shop.count({ where }),
      ]);
      return {
        value: paginate(rows.map(({ owner: _owner, ...s }) => ({ ...s, isVerified: true })), total, query),
        validUntil: earliest(rows.map((r) => r.owner.subscription?.endDate)),
      };
    });
  }

  async getPublicBySlug(slug: string) {
    const shop = await this.prisma.shop.findFirst({
      where: { AND: [{ slug }, publicShopWhere(new Date())] },
      select: PUBLIC_SHOP_SELECT,
    });
    // 404 (not 403) so hidden stores are indistinguishable from stores that do not exist.
    if (!shop) throw new AppException(404, 'SHOP_NOT_FOUND', 'Store not found');
    return { ...shop, isVerified: true }; // verified is derived: visible implies approved
  }
}
