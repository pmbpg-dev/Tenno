import { Injectable } from '@nestjs/common';
import { AppException } from '../../common/app.exception';
import { AnalyticsService } from '../analytics/analytics.service';
import { ShopsService } from '../shops/shops.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

const orNull = async <T>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p;
  } catch (e) {
    if (e instanceof AppException && e.getStatus() === 404) return null; // "nothing yet" is a normal state for a new seller
    throw e;
  }
};

@Injectable()
export class SellerDashboardService {
  constructor(
    private readonly shops: ShopsService,
    private readonly subscriptions: SubscriptionsService,
    private readonly analytics: AnalyticsService,
  ) {}

  /** Everything the seller's home screen needs in one request. All of it is derived from the logged-in user. */
  async overview(userId: string) {
    const [shop, subscription] = await Promise.all([orNull(this.shops.getMine(userId)), orNull(this.subscriptions.getSellerView(userId))]);
    const report = shop ? await this.analytics.sellerReport(userId, 30) : null;
    return {
      shop,
      subscription,
      products: subscription ? { active: subscription.activeProductCount, limit: subscription.productLimit } : null,
      stats: report ? { rangeDays: report.rangeDays, ...report.totals, saved: report.saved } : null,
    };
  }
}
