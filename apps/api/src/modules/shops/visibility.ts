import { Prisma, SellerStatus, ShopStatus, SubscriptionStatus, UserStatus } from '@prisma/client';
import { isSubscriptionCurrent } from '../subscriptions/subscription.rules';

/**
 * THE public-visibility rule. Everything public (store API, products, search, homepage,
 * featured, categories, recommendations) must build on this file and nothing else.
 *
 * Two forms of the SAME rule live side by side so they cannot drift apart:
 *  - hiddenReasons / isStorePubliclyVisible : evaluates an already-loaded shop in TypeScript
 *  - publicShopWhere                         : the Prisma filter, so lists are filtered inside the database
 * An e2e test asserts both agree for every state.
 *
 * Visible only if: shop ACTIVE and not deleted, owner account ACTIVE, seller APPROVED,
 * subscription TRIAL|ACTIVE with endDate strictly after server time now.
 */

export const publicShopWhere = (now: Date): Prisma.ShopWhereInput => ({
  status: ShopStatus.ACTIVE,
  deletedAt: null,
  owner: {
    status: UserStatus.ACTIVE,
    sellerStatus: SellerStatus.APPROVED,
    subscription: {
      is: {
        status: { in: [SubscriptionStatus.TRIAL, SubscriptionStatus.ACTIVE] },
        endDate: { gt: now },
      },
    },
  },
});

export const publicProductWhere = (now: Date): Prisma.ProductWhereInput => ({
  isActive: true,
  shop: publicShopWhere(now),
});

export type HiddenReason =
  | 'SHOP_DELETED'
  | 'SHOP_INACTIVE'
  | 'ACCOUNT_SUSPENDED'
  | 'SELLER_NOT_APPROVED'
  | 'NO_SUBSCRIPTION'
  | 'SUBSCRIPTION_NOT_STARTED'
  | 'SUBSCRIPTION_SUSPENDED'
  | 'SUBSCRIPTION_EXPIRED';

export interface VisibilityInput {
  status: ShopStatus;
  deletedAt: Date | null;
  owner: {
    status: UserStatus;
    sellerStatus: SellerStatus | null;
    subscription: { status: SubscriptionStatus; startDate?: Date | null; endDate: Date | null } | null;
  };
}

/** Empty array means publicly visible. Sellers see these reasons on their dashboard. */
export function hiddenReasons(shop: VisibilityInput, now: Date): HiddenReason[] {
  const reasons: HiddenReason[] = [];
  if (shop.deletedAt) reasons.push('SHOP_DELETED');
  if (shop.status !== ShopStatus.ACTIVE) reasons.push('SHOP_INACTIVE');
  if (shop.owner.status !== UserStatus.ACTIVE) reasons.push('ACCOUNT_SUSPENDED');
  if (shop.owner.sellerStatus !== SellerStatus.APPROVED) reasons.push('SELLER_NOT_APPROVED');

  const sub = shop.owner.subscription;
  if (!sub) {
    reasons.push('NO_SUBSCRIPTION');
  } else if (!isSubscriptionCurrent({ startDate: null, ...sub }, now)) {
    if (sub.status === SubscriptionStatus.SUSPENDED) reasons.push('SUBSCRIPTION_SUSPENDED');
    else if (sub.endDate === null) reasons.push('SUBSCRIPTION_NOT_STARTED');
    else reasons.push('SUBSCRIPTION_EXPIRED');
  }
  return reasons;
}

export const isStorePubliclyVisible = (shop: VisibilityInput, now: Date): boolean =>
  hiddenReasons(shop, now).length === 0;
