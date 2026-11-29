import { SellerStatus } from '@prisma/client';

export type SellerAdminAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

/** Seller approval state machine. A seller can never trigger any of these on themselves (admin-only routes). */
export const SELLER_TRANSITIONS: Record<SellerAdminAction, { from: SellerStatus[]; to: SellerStatus }> = {
  approve: { from: [SellerStatus.PENDING, SellerStatus.REJECTED], to: SellerStatus.APPROVED },
  reject: { from: [SellerStatus.PENDING], to: SellerStatus.REJECTED },
  suspend: { from: [SellerStatus.APPROVED], to: SellerStatus.SUSPENDED },
  reactivate: { from: [SellerStatus.SUSPENDED], to: SellerStatus.APPROVED },
};

export const canTransition = (action: SellerAdminAction, current: SellerStatus | null): boolean =>
  current !== null && SELLER_TRANSITIONS[action].from.includes(current);
