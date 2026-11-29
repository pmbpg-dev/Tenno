import { Injectable } from '@nestjs/common';
import { AnalyticsEventType as T, Prisma, SellerStatus, SubscriptionStatus, UserStatus } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { publicProductWhere, publicShopWhere } from '../shops/visibility';
import { TrackEventDto } from './dto/analytics.dto';
import { lastLocalDates, lastLocalMonths, startOfLocalDay, startOfLocalMonth } from './local-dates';

const CONTACT_TYPES = [T.PHONE_CLICK, T.INSTAGRAM_CLICK, T.TELEGRAM_CLICK, T.WHATSAPP_CLICK];

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records one anonymous event. Events for stores/products that are not publicly visible are silently dropped
   * (same response either way), so this endpoint cannot be used to probe for hidden stores.
   */
  async track(dto: TrackEventDto): Promise<void> {
    const isProductEvent = dto.type === T.PRODUCT_VIEW;
    if (isProductEvent !== (dto.productId !== undefined)) {
      throw new AppException(400, 'INVALID_EVENT', 'productId is required for PRODUCT_VIEW and not allowed for other events');
    }
    const shop = await this.prisma.shop.findFirst({
      where: { AND: [{ slug: dto.shopSlug }, publicShopWhere(new Date())] }, select: { id: true },
    });
    if (!shop) return;

    if (dto.productId) {
      const product = await this.prisma.product.findFirst({
        where: { AND: [{ id: dto.productId, shopId: shop.id }, publicProductWhere(new Date())] }, select: { id: true },
      });
      if (!product) return;
    }
    await this.prisma.analyticsEvent.create({ data: { type: dto.type, shopId: shop.id, productId: dto.productId } });
  }

  /** A seller's own numbers. The shop is resolved from the logged-in user, so nobody can ask for another store's data. */
  async sellerReport(userId: string, days: number) {
    const shop = await this.prisma.shop.findUnique({ where: { ownerId: userId }, select: { id: true } });
    if (!shop) throw new AppException(404, 'SHOP_NOT_FOUND', 'You have not created a store yet');

    const now = new Date();
    const dates = lastLocalDates(now, days);
    const since = startOfLocalDay(dates[0]);
    const where = { shopId: shop.id, createdAt: { gte: since } };

    const [grouped, dailyRows, top, savedShops, savedProducts] = await Promise.all([
      this.prisma.analyticsEvent.groupBy({ by: ['type'], where, _count: { _all: true } }),
      this.prisma.$queryRaw<{ day: string; views: number; contacts: number }[]>(Prisma.sql`
        SELECT to_char(date_trunc('day', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran'), 'YYYY-MM-DD') AS day,
               (count(*) FILTER (WHERE type IN ('STORE_VIEW', 'PRODUCT_VIEW')))::int AS views,
               (count(*) FILTER (WHERE type IN ('PHONE_CLICK', 'INSTAGRAM_CLICK', 'TELEGRAM_CLICK', 'WHATSAPP_CLICK')))::int AS contacts
        FROM "AnalyticsEvent"
        WHERE "shopId" = ${shop.id} AND "createdAt" >= ${since}
        GROUP BY 1 ORDER BY 1`),
      this.prisma.analyticsEvent.groupBy({
        by: ['productId'], where: { ...where, type: T.PRODUCT_VIEW, productId: { not: null } },
        _count: { _all: true }, orderBy: { _count: { productId: 'desc' } }, take: 5,
      }),
      this.prisma.savedShop.count({ where: { shopId: shop.id } }),
      this.prisma.favorite.count({ where: { product: { shopId: shop.id } } }),
    ]);

    const count = (t: T) => grouped.find((g) => g.type === t)?._count._all ?? 0;
    const storeViews = count(T.STORE_VIEW);
    const productViews = count(T.PRODUCT_VIEW);
    const byDay = new Map(dailyRows.map((r) => [r.day, r]));

    const productIds = top.map((t) => t.productId).filter((id): id is string => id !== null);
    const names = await this.prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, slug: true } });

    return {
      rangeDays: days,
      totals: {
        storeViews,
        productViews,
        totalViews: storeViews + productViews,
        contactClicks: CONTACT_TYPES.reduce((sum, t) => sum + count(t), 0),
        phoneClicks: count(T.PHONE_CLICK),
        instagramClicks: count(T.INSTAGRAM_CLICK),
        telegramClicks: count(T.TELEGRAM_CLICK),
        whatsappClicks: count(T.WHATSAPP_CLICK),
        mapClicks: count(T.MAP_CLICK),
      },
      saved: { shops: savedShops, products: savedProducts },
      daily: dates.map((date) => ({ date, views: byDay.get(date)?.views ?? 0, contacts: byDay.get(date)?.contacts ?? 0 })),
      topProducts: top.flatMap((t) => {
        const p = names.find((n) => n.id === t.productId);
        return p ? [{ name: p.name, slug: p.slug, views: t._count._all }] : []; // products deleted since are skipped
      }),
    };
  }

  // ───────── Platform statistics (admin) ─────────

  async platformOverview() {
    const now = new Date();
    const live = [SubscriptionStatus.TRIAL, SubscriptionStatus.ACTIVE];
    const [users, sellers, pendingSellers, products, featuredStores, trial, active, expired, suspended, notStarted] = await Promise.all([
      this.prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { role: 'SELLER' } }),
      this.prisma.user.count({ where: { sellerStatus: SellerStatus.PENDING } }),
      this.prisma.product.count(),
      this.prisma.shop.count({ where: { storeType: { in: ['FEATURED', 'PREMIUM'] }, deletedAt: null } }),
      this.prisma.subscription.count({ where: { status: SubscriptionStatus.TRIAL, endDate: { gt: now } } }),
      this.prisma.subscription.count({ where: { status: SubscriptionStatus.ACTIVE, endDate: { gt: now } } }),
      this.prisma.subscription.count({
        where: { OR: [{ status: SubscriptionStatus.EXPIRED }, { status: { in: live }, endDate: { lte: now } }] },
      }),
      this.prisma.subscription.count({ where: { status: SubscriptionStatus.SUSPENDED } }),
      this.prisma.subscription.count({ where: { status: { in: live }, endDate: null } }),
    ]);
    return {
      totals: { users, sellers, pendingSellers, activeSubscriptions: trial + active, expiredSubscriptions: expired, products, featuredStores },
      subscriptionStatus: { trial, active, expired, suspended, notStarted },
    };
  }

  /** New users / stores / products per month (local months), last 12 by default. */
  async platformGrowth(months = 12) {
    const list = lastLocalMonths(new Date(), months);
    const since = startOfLocalMonth(list[0]);
    const series = async (table: 'User' | 'Shop' | 'Product'): Promise<number[]> => {
      const rows = await this.prisma.$queryRaw<{ month: string; n: number }[]>(Prisma.sql`
        SELECT to_char(date_trunc('month', ("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran'), 'YYYY-MM') AS month, count(*)::int AS n
        FROM ${Prisma.raw(`"${table}"`)} WHERE "createdAt" >= ${since} GROUP BY 1`);
      const byMonth = new Map(rows.map((r) => [r.month, r.n]));
      return list.map((m) => byMonth.get(m) ?? 0);
    };
    const [users, shops, products] = await Promise.all([series('User'), series('Shop'), series('Product')]);
    return { months: list, users, shops, products };
  }
}
