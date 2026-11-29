import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { paginate, skipOf } from '../../common/pagination';
import { PrismaService } from '../../prisma/prisma.service';
import { CacheNS, CacheService } from '../cache/cache.service';
import { earliest } from '../cache/cache.ttl';
import { PUBLIC_PRODUCT_LIST_SELECT, toPublicListItem } from '../products/public-products.service';
import { PUBLIC_SHOP_SELECT, SHOP_RANKING } from '../shops/shops.service';
import { publicProductWhere, publicShopWhere } from '../shops/visibility';
import { SearchQueryDto } from './dto/search.dto';
import { textVariants, tokenize } from './search-text';

const contains = (value: string): Prisma.StringFilter => ({ contains: value, mode: 'insensitive' });

/** Every token must match somewhere; a token matches if any of its spellings matches any of the fields. */
const allTokens = <T>(tokens: string[], perVariant: (variant: string) => T[]): { AND: { OR: T[] }[] } => ({
  AND: tokens.map((t) => ({ OR: textVariants(t).flatMap(perVariant) })),
});

const productText = (tokens: string[]): Prisma.ProductWhereInput =>
  allTokens<Prisma.ProductWhereInput>(tokens, (v) => [
    { name: contains(v) },
    { category: { name: contains(v) } },
    { shop: { shopName: contains(v) } },
  ]);

const shopText = (tokens: string[]): Prisma.ShopWhereInput =>
  allTokens<Prisma.ShopWhereInput>(tokens, (v) => [{ shopName: contains(v) }]);

const PRODUCT_ORDER: Record<SearchQueryDto['sort'], Prisma.ProductOrderByWithRelationInput[]> = {
  // Featured/premium stores get discovery priority, normal stores are still listed (just after), deterministically.
  relevance: [{ shop: { storeType: 'desc' } }, { createdAt: 'desc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
  name: [{ name: 'asc' }, { id: 'asc' }],
};

const SHOP_ORDER: Record<SearchQueryDto['sort'], Prisma.ShopOrderByWithRelationInput[]> = {
  relevance: SHOP_RANKING,
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
  name: [{ shopName: 'asc' }, { id: 'asc' }],
};

const ENDS = { select: { subscription: { select: { endDate: true } } } } as const;

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  async search(query: SearchQueryDto) {
    const tokens = tokenize(query.q);
    // The user typed something, but all of it was wildcard noise: that matches nothing, not everything.
    if (query.q !== undefined && tokens.length === 0) return paginate([], 0, query);
    return query.type === 'shops' ? this.searchShops(query, tokens) : this.searchProducts(query, tokens);
  }

  private async searchProducts(query: SearchQueryDto, tokens: string[]) {
    const where: Prisma.ProductWhereInput = {
      AND: [
        publicProductWhere(new Date()), // the single visibility rule
        ...(tokens.length ? [productText(tokens)] : []),
        ...(query.categorySlug ? [{ category: { slug: query.categorySlug } }] : []),
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where, orderBy: PRODUCT_ORDER[query.sort], skip: skipOf(query), take: query.limit, select: PUBLIC_PRODUCT_LIST_SELECT,
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(rows.map(toPublicListItem), total, query);
  }

  private async searchShops(query: SearchQueryDto, tokens: string[]) {
    const where: Prisma.ShopWhereInput = {
      AND: [
        publicShopWhere(new Date()),
        ...(tokens.length ? [shopText(tokens)] : []),
        // "stores that sell something in this category"
        ...(query.categorySlug ? [{ products: { some: { isActive: true, category: { slug: query.categorySlug } } } }] : []),
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.shop.findMany({
        where, orderBy: SHOP_ORDER[query.sort], skip: skipOf(query), take: query.limit, select: PUBLIC_SHOP_SELECT,
      }),
      this.prisma.shop.count({ where }),
    ]);
    return paginate(rows.map((s) => ({ ...s, isVerified: true })), total, query);
  }

  /** Typeahead: a few stores, products and categories. Short TTL, clipped to the soonest expiry it shows. */
  async suggest(raw: string) {
    const tokens = tokenize(raw);
    if (tokens.length === 0) return { shops: [], products: [], categories: [] };

    return this.cache.getOrSet(CacheNS.SUGGEST, `s:${tokens.join(' ')}`, 30, async () => {
      const now = new Date();
      const [shops, products, categories] = await Promise.all([
        this.prisma.shop.findMany({
          where: { AND: [publicShopWhere(now), shopText(tokens)] }, orderBy: SHOP_RANKING, take: 5,
          select: { slug: true, shopName: true, profileImage: true, owner: ENDS },
        }),
        this.prisma.product.findMany({
          where: { AND: [publicProductWhere(now), productText(tokens)] }, orderBy: PRODUCT_ORDER.relevance, take: 5,
          select: { slug: true, name: true, shop: { select: { slug: true, shopName: true, owner: ENDS } } },
        }),
        this.prisma.category.findMany({
          where: { isActive: true, ...allTokens<Prisma.CategoryWhereInput>(tokens, (v) => [{ name: contains(v) }]) },
          orderBy: [{ displayOrder: 'asc' }], take: 5, select: { slug: true, name: true },
        }),
      ]);

      const validUntil = earliest([
        ...shops.map((s) => s.owner.subscription?.endDate),
        ...products.map((p) => p.shop.owner.subscription?.endDate),
      ]);
      return {
        validUntil,
        value: {
          shops: shops.map(({ owner: _o, ...s }) => s),
          products: products.map((p) => ({ slug: p.slug, name: p.name, shop: { slug: p.shop.slug, shopName: p.shop.shopName } })),
          categories,
        },
      };
    });
  }
}
