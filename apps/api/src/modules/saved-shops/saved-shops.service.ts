import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, PaginationQueryDto, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_SHOP_SELECT } from '../shops/shops.service';
import { publicShopWhere } from '../shops/visibility';

const MAX_SAVED_SHOPS = 500;

@Injectable()
export class SavedShopsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Idempotent and race-safe, same approach as favorites: unique (userId, shopId) + skipDuplicates. */
  async add(userId: string, shopId: string) {
    const visible = await this.prisma.shop.findFirst({
      where: { AND: [{ id: shopId }, publicShopWhere(new Date())] }, select: { id: true },
    });
    if (!visible) throw new AppException(404, 'SHOP_NOT_FOUND', 'Store not found');

    if ((await this.prisma.savedShop.count({ where: { userId } })) >= MAX_SAVED_SHOPS) {
      throw new AppException(409, 'SAVED_SHOPS_LIMIT', `You can save at most ${MAX_SAVED_SHOPS} stores`);
    }
    try {
      await this.prisma.savedShop.createMany({ data: [{ userId, shopId }], skipDuplicates: true });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new AppException(404, 'SHOP_NOT_FOUND', 'Store not found');
      }
      throw err;
    }
    return { saved: true };
  }

  async remove(userId: string, shopId: string): Promise<void> {
    await this.prisma.savedShop.deleteMany({ where: { userId, shopId } });
  }

  async list(userId: string, query: PaginationQueryDto) {
    const where: Prisma.SavedShopWhereInput = { userId, shop: publicShopWhere(new Date()) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.savedShop.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: skipOf(query), take: query.limit,
        select: { shop: { select: PUBLIC_SHOP_SELECT } },
      }),
      this.prisma.savedShop.count({ where }),
    ]);
    return paginate(rows.map((r) => ({ ...r.shop, isVerified: true })), total, query);
  }

  async status(userId: string, ids: string[]) {
    const rows = await this.prisma.savedShop.findMany({ where: { userId, shopId: { in: ids } }, select: { shopId: true } });
    return { saved: rows.map((r) => r.shopId) };
  }
}
