import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { publicProductWhere, publicShopWhere } from '../shops/visibility';
import { PublicProductsQueryDto } from './dto/product.dto';

/** Explicit allow-lists. Exact stock numbers, ownerId and timestamps are never public; only an in-stock flag is. */
export const PUBLIC_PRODUCT_LIST_SELECT = {
  id: true, slug: true, name: true,
  category: { select: { name: true, slug: true } },
  images: { select: { imageUrl: true }, orderBy: { displayOrder: 'asc' }, take: 1 },
  shop: { select: { slug: true, shopName: true, profileImage: true } },
  variants: { select: { quantity: true } },
} satisfies Prisma.ProductSelect;

const DETAIL_SELECT = {
  id: true, slug: true, name: true, description: true,
  category: { select: { name: true, slug: true } },
  images: { select: { imageUrl: true, displayOrder: true }, orderBy: { displayOrder: 'asc' } },
  variants: { select: { size: true, color: true, quantity: true }, orderBy: [{ size: 'asc' }, { color: 'asc' }] },
  shop: { select: { slug: true, shopName: true, profileImage: true, address: true } },
} satisfies Prisma.ProductSelect;

type ListRow = Prisma.ProductGetPayload<{ select: typeof PUBLIC_PRODUCT_LIST_SELECT }>;

/** The one public card shape for a product: used by catalogue, search and favorites. No exact stock is exposed. */
export function toPublicListItem({ variants, images, ...p }: ListRow) {
  return { ...p, image: images[0]?.imageUrl ?? null, inStock: variants.some((v) => v.quantity > 0) };
}

@Injectable()
export class PublicProductsService {
  constructor(private readonly prisma: PrismaService) {}

  private categoryFilter(slug?: string): Prisma.ProductWhereInput[] {
    return slug ? [{ category: { slug } }] : [];
  }

  list(query: PublicProductsQueryDto) {
    return this.page({ AND: [publicProductWhere(new Date()), ...this.categoryFilter(query.categorySlug)] }, query);
  }

  async listByShop(shopSlug: string, query: PublicProductsQueryDto) {
    const now = new Date();
    const shop = await this.prisma.shop.findFirst({ where: { AND: [{ slug: shopSlug }, publicShopWhere(now)] }, select: { id: true } });
    if (!shop) throw new AppException(404, 'SHOP_NOT_FOUND', 'Store not found');
    return this.page({ AND: [publicProductWhere(now), { shopId: shop.id }, ...this.categoryFilter(query.categorySlug)] }, query);
  }

  async detail(shopSlug: string, productSlug: string) {
    const p = await this.prisma.product.findFirst({
      where: { AND: [publicProductWhere(new Date()), { slug: productSlug, shop: { slug: shopSlug } }] },
      select: DETAIL_SELECT,
    });
    if (!p) throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    const { variants, ...rest } = p;
    return {
      ...rest,
      inStock: variants.some((v) => v.quantity > 0),
      variants: variants.map((v) => ({ size: v.size, color: v.color, inStock: v.quantity > 0 })),
      shop: { ...p.shop, isVerified: true }, // visible implies approved
    };
  }

  private async page(where: Prisma.ProductWhereInput, query: PublicProductsQueryDto) {
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: skipOf(query), take: query.limit, select: PUBLIC_PRODUCT_LIST_SELECT,
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(rows.map(toPublicListItem), total, query);
  }
}
