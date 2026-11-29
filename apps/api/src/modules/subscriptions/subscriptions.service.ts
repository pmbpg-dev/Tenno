import { Injectable } from '@nestjs/common';
import { Plan, PlanType, Prisma, Subscription, SubscriptionAction, SubscriptionStatus } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import {
  addDays,
  adjustEnd,
  effectiveStatus,
  isSubscriptionCurrent,
  remainingDays,
  remainingMs,
  statusAfterTimeChange,
  wholeDaysBetween,
} from './subscription.rules';

type SubscriptionWithPlan = Subscription & { plan: Plan };

export interface SubscriptionView {
  planType: PlanType;
  isTrial: boolean;
  status: SubscriptionStatus;
  startDate: Date | null;
  endDate: Date | null;
  remainingDays: number;
  remainingSeconds: number;
  productLimit: number;
  /** Server clock at response time. Clients must count down from this, never from the device clock. */
  serverTime: Date;
}

export const toSubscriptionView = (s: SubscriptionWithPlan, now: Date): SubscriptionView => ({
  planType: s.plan.type,
  isTrial: s.plan.type === PlanType.TRIAL,
  status: effectiveStatus(s, now),
  startDate: s.startDate,
  endDate: s.endDate,
  remainingDays: remainingDays(s, now),
  remainingSeconds: Math.floor(remainingMs(s, now) / 1000),
  productLimit: s.plan.maxActiveProducts,
  serverTime: now,
});

interface HistoryInput {
  subscription: Subscription;
  adminId: string | null;
  action: SubscriptionAction;
  newEndDate: Date | null;
  newStatus: SubscriptionStatus;
  note?: string;
}

@Injectable()
export class SubscriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSellerView(userId: string) {
    const now = new Date();
    const sub = await this.prisma.subscription.findUnique({ where: { userId }, include: { plan: true } });
    if (!sub) throw new AppException(404, 'SUBSCRIPTION_NOT_FOUND', 'No subscription found');
    const activeProductCount = await this.prisma.product.count({
      where: { isActive: true, shop: { ownerId: userId } },
    });
    return { ...toSubscriptionView(sub, now), activeProductCount };
  }

  async getAdminView(sellerId: string) {
    const now = new Date();
    const sub = await this.prisma.subscription.findUnique({ where: { userId: sellerId }, include: { plan: true } });
    if (!sub) throw new AppException(404, 'SUBSCRIPTION_NOT_FOUND', 'No subscription found');
    return toSubscriptionView(sub, now);
  }

  async history(sellerId: string, page: number, limit: number) {
    const where = { sellerId };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.subscriptionHistory.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, action: true, adminId: true, previousEndDate: true, newEndDate: true,
          previousStatus: true, newStatus: true, daysAdded: true, daysRemoved: true, note: true, createdAt: true,
        },
      }),
      this.prisma.subscriptionHistory.count({ where }),
    ]);
    return { data, page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  /** Called inside the approval transaction. Starts the trial clock the first time a seller is approved. */
  async startTrialOnApproval(tx: Prisma.TransactionClient, sellerId: string, adminId: string, now: Date) {
    const sub = await this.lock(tx, sellerId);
    if (sub.startDate || sub.endDate) return; // never reset a period that already exists
    const endDate = addDays(now, sub.plan.durationDays);
    await tx.subscription.update({ where: { id: sub.id }, data: { startDate: now, endDate } });
    await this.record(tx, {
      subscription: sub, adminId, action: SubscriptionAction.TRIAL_STARTED, newEndDate: endDate,
      newStatus: sub.status, note: 'Trial started on approval',
    });
  }

  async adjustTime(adminId: string, sellerId: string, days: number, note: string) {
    return this.prisma.$transaction(async (tx) => {
      const sub = await this.lock(tx, sellerId);
      const now = new Date();
      if (days < 0 && !sub.endDate) {
        throw new AppException(409, 'NO_ACTIVE_PERIOD', 'This subscription has no end date to reduce');
      }
      const newEnd = adjustEnd(sub.endDate, days, now);
      const newStatus = statusAfterTimeChange(sub.status, sub.plan.type, newEnd, now);
      const updated = await tx.subscription.update({
        where: { id: sub.id },
        data: { endDate: newEnd, status: newStatus, startDate: sub.startDate ?? now },
        include: { plan: true },
      });
      await this.record(tx, {
        subscription: sub, adminId, newEndDate: newEnd, newStatus, note,
        action: days > 0 ? SubscriptionAction.TIME_ADDED : SubscriptionAction.TIME_REMOVED,
      });
      return toSubscriptionView(updated, now);
    });
  }

  async setExpiry(adminId: string, sellerId: string, endDate: Date, note: string) {
    return this.prisma.$transaction(async (tx) => {
      const sub = await this.lock(tx, sellerId);
      const now = new Date();
      if (sub.startDate && endDate.getTime() < sub.startDate.getTime()) {
        throw new AppException(400, 'INVALID_END_DATE', 'End date cannot be before the start date');
      }
      const newStatus = statusAfterTimeChange(sub.status, sub.plan.type, endDate, now);
      const updated = await tx.subscription.update({
        where: { id: sub.id },
        data: { endDate, status: newStatus, startDate: sub.startDate ?? now },
        include: { plan: true },
      });
      await this.record(tx, {
        subscription: sub, adminId, action: SubscriptionAction.EXPIRY_SET, newEndDate: endDate, newStatus, note,
      });
      return toSubscriptionView(updated, now);
    });
  }

  async setStatus(adminId: string, sellerId: string, status: SubscriptionStatus, note: string) {
    return this.prisma.$transaction(async (tx) => {
      const sub = await this.lock(tx, sellerId);
      if (sub.status === status) throw new AppException(409, 'NO_CHANGE', 'Subscription already has this status');
      const updated = await tx.subscription.update({ where: { id: sub.id }, data: { status }, include: { plan: true } });
      await this.record(tx, {
        subscription: sub, adminId, action: SubscriptionAction.STATUS_CHANGED, newEndDate: sub.endDate, newStatus: status, note,
      });
      return toSubscriptionView(updated, new Date());
    });
  }

  /**
   * Manual activation of a purchased plan (payments are handled outside the app for now).
   * If the seller still has a valid period the new plan STACKS on top of it, so no paid time is lost.
   */
  async activatePlan(adminId: string, sellerId: string, planType: PlanType, note?: string) {
    return this.prisma.$transaction(async (tx) => {
      const sub = await this.lock(tx, sellerId);
      const now = new Date();
      if (sub.status === SubscriptionStatus.SUSPENDED) {
        throw new AppException(409, 'SUBSCRIPTION_SUSPENDED', 'Change the suspended status before activating a plan');
      }
      const plan = await tx.plan.findUnique({ where: { type: planType } });
      if (!plan || !plan.isActive) throw new AppException(400, 'PLAN_UNAVAILABLE', 'This plan is not available');

      const stacking = isSubscriptionCurrent(sub, now);
      const base = stacking && sub.endDate ? sub.endDate : now;
      const newEnd = addDays(base, plan.durationDays);
      const updated = await tx.subscription.update({
        where: { id: sub.id },
        data: {
          planId: plan.id,
          status: SubscriptionStatus.ACTIVE,
          startDate: stacking ? (sub.startDate ?? now) : now,
          endDate: newEnd,
        },
        include: { plan: true },
      });
      await this.record(tx, {
        subscription: sub, adminId, action: SubscriptionAction.PLAN_ACTIVATED, newEndDate: newEnd,
        newStatus: SubscriptionStatus.ACTIVE, note,
      });
      return toSubscriptionView(updated, now);
    });
  }

  /** Row lock serialises concurrent admin edits (and the sync job) on one seller's subscription. */
  private async lock(tx: Prisma.TransactionClient, sellerId: string): Promise<SubscriptionWithPlan> {
    await tx.$queryRaw`SELECT id FROM "Subscription" WHERE "userId" = ${sellerId} FOR UPDATE`;
    const sub = await tx.subscription.findUnique({ where: { userId: sellerId }, include: { plan: true } });
    if (!sub) throw new AppException(404, 'SUBSCRIPTION_NOT_FOUND', 'No subscription found for this seller');
    return sub;
  }

  /** Append-only audit record. `previous*` values come from the locked row, so they cannot be stale. */
  private async record(tx: Prisma.TransactionClient, i: HistoryInput): Promise<void> {
    const prevEnd = i.subscription.endDate;
    const diff = prevEnd && i.newEndDate ? wholeDaysBetween(prevEnd, i.newEndDate) : 0;
    const added = i.newEndDate && !prevEnd ? wholeDaysBetween(new Date(), i.newEndDate) : diff;
    await tx.subscriptionHistory.create({
      data: {
        subscriptionId: i.subscription.id,
        sellerId: i.subscription.userId,
        adminId: i.adminId,
        action: i.action,
        previousEndDate: prevEnd,
        newEndDate: i.newEndDate,
        previousStatus: i.subscription.status,
        newStatus: i.newStatus,
        daysAdded: Math.max(0, added),
        daysRemoved: Math.max(0, -added),
        note: i.note,
      },
    });
  }
}
