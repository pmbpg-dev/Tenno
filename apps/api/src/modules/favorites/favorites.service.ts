import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, PaginationQueryDto, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { PUBLIC_PRODUCT_LIST_SELECT, toPublicListItem } from '../products/public-products.service';
import { publicProductWhere } from '../shops/visibility';

const MAX_FAVORITES = 1000;

@Injectable()
export class FavoritesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Idempotent: saving twice (or 10 times in parallel) leaves exactly one row. The unique (userId, productId)
   * constraint is the guarantee; skipDuplicates turns a conflict into a no-op instead of an error.
   */
  async add(userId: string, productId: string) {
    const visible = await this.prisma.product.findFirst({
      where: { AND: [{ id: productId }, publicProductWhere(new Date())] }, select: { id: true },
    });
    if (!visible) throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');

    if ((await this.prisma.favorite.count({ where: { userId } })) >= MAX_FAVORITES) {
      throw new AppException(409, 'FAVORITES_LIMIT', `You can save at most ${MAX_FAVORITES} products`);
    }
    try {
      await this.prisma.favorite.createMany({ data: [{ userId, productId }], skipDuplicates: true });
    } catch (err) {
      // The product was deleted between the visibility check and the insert (foreign key).
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      }
      throw err;
    }
    return { saved: true };
  }

  async remove(userId: string, productId: string): Promise<void> {
    await this.prisma.favorite.deleteMany({ where: { userId, productId } }); // idempotent
  }

  /** Only products that are publicly visible right now. Hidden ones stay saved but are not shown or counted. */
  async list(userId: string, query: PaginationQueryDto) {
    const where: Prisma.FavoriteWhereInput = { userId, product: publicProductWhere(new Date()) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.favorite.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: skipOf(query), take: query.limit,
        select: { product: { select: PUBLIC_PRODUCT_LIST_SELECT } },
      }),
      this.prisma.favorite.count({ where }),
    ]);
    return paginate(rows.map((r) => toPublicListItem(r.product)), total, query);
  }

  async status(userId: string, ids: string[]) {
    const rows = await this.prisma.favorite.findMany({ where: { userId, productId: { in: ids } }, select: { productId: true } });
    return { saved: rows.map((r) => r.productId) };
  }
}
