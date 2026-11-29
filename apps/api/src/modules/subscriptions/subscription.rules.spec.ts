import { PlanType, SubscriptionStatus as S } from '@prisma/client';
import { adjustEnd, effectiveStatus, remainingDays, statusAfterTimeChange } from './subscription.rules';

const NOW = new Date('2026-10-02T12:00:00Z');
const inDays = (d: number) => new Date(NOW.getTime() + d * 86_400_000);

describe('subscription rules', () => {
  it('TRIAL/ACTIVE with future endDate keep their status', () => {
    expect(effectiveStatus({ status: S.TRIAL, startDate: null, endDate: inDays(1) }, NOW)).toBe(S.TRIAL);
    expect(effectiveStatus({ status: S.ACTIVE, startDate: null, endDate: inDays(1) }, NOW)).toBe(S.ACTIVE);
  });
  it('TRIAL/ACTIVE with endDate <= now become EXPIRED', () => {
    expect(effectiveStatus({ status: S.TRIAL, startDate: null, endDate: NOW }, NOW)).toBe(S.EXPIRED);
    expect(effectiveStatus({ status: S.ACTIVE, startDate: null, endDate: inDays(-1) }, NOW)).toBe(S.EXPIRED);
  });
  it('SUSPENDED and EXPIRED never change by time alone', () => {
    expect(effectiveStatus({ status: S.SUSPENDED, startDate: null, endDate: inDays(9) }, NOW)).toBe(S.SUSPENDED);
    expect(effectiveStatus({ status: S.EXPIRED, startDate: null, endDate: inDays(9) }, NOW)).toBe(S.EXPIRED);
  });
  it('remaining days is derived from endDate and server now, rounded up, never negative', () => {
    expect(remainingDays({ status: S.ACTIVE, startDate: null, endDate: inDays(2.2) }, NOW)).toBe(3);
    expect(remainingDays({ status: S.ACTIVE, startDate: null, endDate: inDays(-5) }, NOW)).toBe(0);
    expect(remainingDays({ status: S.SUSPENDED, startDate: null, endDate: inDays(5) }, NOW)).toBe(0);
  });
  it('adding time to an expired subscription counts from now, not from the old endDate', () => {
    expect(adjustEnd(inDays(-100), 10, NOW).getTime()).toBe(inDays(10).getTime());
  });
  it('adding time to a live subscription extends its endDate', () => {
    expect(adjustEnd(inDays(5), 10, NOW).getTime()).toBe(inDays(15).getTime());
  });
  it('removing time counts back from endDate and can push it into the past', () => {
    expect(adjustEnd(inDays(5), -10, NOW).getTime()).toBe(inDays(-5).getTime());
  });
  it('status after time change: expired when in the past, otherwise by plan; suspended is sticky', () => {
    expect(statusAfterTimeChange(S.ACTIVE, PlanType.ONE_MONTH, inDays(-1), NOW)).toBe(S.EXPIRED);
    expect(statusAfterTimeChange(S.EXPIRED, PlanType.ONE_MONTH, inDays(5), NOW)).toBe(S.ACTIVE);
    expect(statusAfterTimeChange(S.EXPIRED, PlanType.TRIAL, inDays(5), NOW)).toBe(S.TRIAL);
    expect(statusAfterTimeChange(S.SUSPENDED, PlanType.ONE_MONTH, inDays(5), NOW)).toBe(S.SUSPENDED);
  });
});
