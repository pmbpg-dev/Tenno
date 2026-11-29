import { PlanType, SubscriptionStatus } from '@prisma/client';

/**
 * Pure subscription state rules. No database, no clock: `now` is always passed in
 * (callers use SERVER time, never client time).
 */
export const DAY_MS = 86_400_000;
export const MAX_ADJUST_DAYS = 3650;

export interface SubscriptionState {
  status: SubscriptionStatus;
  startDate: Date | null;
  endDate: Date | null;
}

export const addDays = (d: Date, days: number): Date => new Date(d.getTime() + days * DAY_MS);

/** True only for a TRIAL/ACTIVE subscription whose endDate is strictly in the future. */
export function isSubscriptionCurrent(s: SubscriptionState, now: Date): boolean {
  return (
    (s.status === SubscriptionStatus.TRIAL || s.status === SubscriptionStatus.ACTIVE) &&
    s.endDate !== null &&
    s.endDate.getTime() > now.getTime()
  );
}

/** Status as it should be seen right now, regardless of whether the sync job has run yet. */
export function effectiveStatus(s: SubscriptionState, now: Date): SubscriptionStatus {
  const live = s.status === SubscriptionStatus.TRIAL || s.status === SubscriptionStatus.ACTIVE;
  if (live && s.endDate && s.endDate.getTime() <= now.getTime()) return SubscriptionStatus.EXPIRED;
  return s.status;
}

export function remainingMs(s: SubscriptionState, now: Date): number {
  if (!isSubscriptionCurrent(s, now) || !s.endDate) return 0;
  return s.endDate.getTime() - now.getTime();
}

export const remainingDays = (s: SubscriptionState, now: Date): number => Math.ceil(remainingMs(s, now) / DAY_MS);

/**
 * Adding time to a lapsed/unstarted subscription counts from now (never from a stale past endDate).
 * Removing time counts back from the current endDate.
 */
export function adjustEnd(currentEnd: Date | null, deltaDays: number, now: Date): Date {
  if (deltaDays > 0) {
    const base = currentEnd && currentEnd.getTime() > now.getTime() ? currentEnd : now;
    return addDays(base, deltaDays);
  }
  if (!currentEnd) throw new Error('Cannot reduce a subscription that has no end date');
  return addDays(currentEnd, deltaDays);
}

/** SUSPENDED is sticky: only an explicit status change leaves it. */
export function statusAfterTimeChange(
  previous: SubscriptionStatus,
  planType: PlanType,
  newEnd: Date,
  now: Date,
): SubscriptionStatus {
  if (previous === SubscriptionStatus.SUSPENDED) return SubscriptionStatus.SUSPENDED;
  if (newEnd.getTime() <= now.getTime()) return SubscriptionStatus.EXPIRED;
  return planType === PlanType.TRIAL ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE;
}

export const wholeDaysBetween = (from: Date, to: Date): number =>
  Math.round((to.getTime() - from.getTime()) / DAY_MS);
