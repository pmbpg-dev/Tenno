import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SubscriptionAction, SubscriptionStatus } from '@prisma/client';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { CacheService, SHOP_CHANGED } from '../cache/cache.service';

const SYNC_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Keeps the STORED status in line with the clock for reporting and admin tables.
 * Visibility never depends on this job: every query compares endDate with server time directly.
 * Safe to run on several instances: rows are claimed with FOR UPDATE SKIP LOCKED.
 */
@Injectable()
export class SubscriptionSyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionSyncService.name);
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  onModuleInit(): void {
    if (getEnv().NODE_ENV === 'test') return;
    this.timer = setInterval(() => {
      this.syncExpired().catch((err: unknown) => this.logger.error(`Expiry sync failed: ${String(err)}`));
    }, SYNC_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async syncExpired(now: Date = new Date()): Promise<number> {
    const count = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string; userId: string; status: string; endDate: Date }[]>`
        SELECT id, "userId", status::text AS status, "endDate"
        FROM "Subscription"
        WHERE status IN ('TRIAL', 'ACTIVE') AND "endDate" <= ${now}
        FOR UPDATE SKIP LOCKED`;
      if (rows.length === 0) return 0;

      await tx.subscription.updateMany({
        where: { id: { in: rows.map((r) => r.id) } },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      await tx.subscriptionHistory.createMany({
        data: rows.map((r) => ({
          subscriptionId: r.id,
          sellerId: r.userId,
          adminId: null,
          action: SubscriptionAction.AUTO_EXPIRED,
          previousStatus: r.status as SubscriptionStatus,
          newStatus: SubscriptionStatus.EXPIRED,
          previousEndDate: r.endDate,
          newEndDate: r.endDate,
          note: 'Expired automatically',
        })),
      });
      return rows.length;
    });
    if (count > 0) {
      this.logger.log(`Marked ${count} subscription(s) as EXPIRED`);
      await this.cache.invalidate(...SHOP_CHANGED);
    }
    return count;
  }
}
