import { SellerStatus as S } from '@prisma/client';
import { canTransition } from './seller-status.rules';

describe('seller approval state machine', () => {
  it('pending can be approved or rejected', () => {
    expect(canTransition('approve', S.PENDING)).toBe(true);
    expect(canTransition('reject', S.PENDING)).toBe(true);
  });
  it('only approved sellers can be suspended; only suspended can be reactivated', () => {
    expect(canTransition('suspend', S.APPROVED)).toBe(true);
    expect(canTransition('suspend', S.PENDING)).toBe(false);
    expect(canTransition('reactivate', S.SUSPENDED)).toBe(true);
    expect(canTransition('reactivate', S.APPROVED)).toBe(false);
  });
  it('a rejected seller can be reconsidered but cannot be rejected twice', () => {
    expect(canTransition('approve', S.REJECTED)).toBe(true);
    expect(canTransition('reject', S.REJECTED)).toBe(false);
  });
  it('a suspended seller cannot be approved directly (must be reactivated)', () => {
    expect(canTransition('approve', S.SUSPENDED)).toBe(false);
  });
  it('customers (null seller status) have no valid transitions', () => {
    expect(canTransition('approve', null)).toBe(false);
  });
});
