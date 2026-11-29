import type { SellerStatus } from '@/types/api';

export type SellerAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

/** Mirrors the API's approval state machine so the UI only offers actions the API will accept. The API remains the authority. */
const AVAILABLE: Record<SellerStatus, SellerAction[]> = {
  PENDING: ['approve', 'reject'],
  APPROVED: ['suspend'],
  REJECTED: ['approve'],
  SUSPENDED: ['reactivate'],
};

export const actionsFor = (status: SellerStatus | null): SellerAction[] => (status ? AVAILABLE[status] : []);

/** Rejecting or suspending must record a reason. */
export const noteModeFor = (action: SellerAction): 'optional' | 'required' => (action === 'reject' || action === 'suspend' ? 'required' : 'optional');
export const isDestructive = (action: SellerAction): boolean => action === 'reject' || action === 'suspend';
