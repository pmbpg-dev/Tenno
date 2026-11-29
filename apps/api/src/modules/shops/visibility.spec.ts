import { SellerStatus, ShopStatus, SubscriptionStatus, UserStatus } from '@prisma/client';
import { hiddenReasons, isStorePubliclyVisible, VisibilityInput } from './visibility';

const NOW = new Date('2026-10-02T12:00:00Z');
const inDays = (d: number) => new Date(NOW.getTime() + d * 86_400_000);

const shop = (over: {
  shop?: Partial<VisibilityInput>;
  owner?: Partial<VisibilityInput['owner']>;
  sub?: Partial<NonNullable<VisibilityInput['owner']['subscription']>> | null;
} = {}): VisibilityInput => ({
  status: ShopStatus.ACTIVE,
  deletedAt: null,
  ...over.shop,
  owner: {
    status: UserStatus.ACTIVE,
    sellerStatus: SellerStatus.APPROVED,
    subscription:
      over.sub === null ? null : { status: SubscriptionStatus.TRIAL, endDate: inDays(30), ...over.sub },
    ...over.owner,
  },
});

describe('isStorePubliclyVisible (business rules)', () => {
  it('approved seller with valid trial => visible', () => {
    expect(isStorePubliclyVisible(shop(), NOW)).toBe(true);
  });
  it('approved seller with expired trial => hidden', () => {
    const s = shop({ sub: { status: SubscriptionStatus.TRIAL, endDate: inDays(-1) } });
    expect(isStorePubliclyVisible(s, NOW)).toBe(false);
    expect(hiddenReasons(s, NOW)).toEqual(['SUBSCRIPTION_EXPIRED']);
  });
  it('approved seller with active subscription => visible', () => {
    expect(isStorePubliclyVisible(shop({ sub: { status: SubscriptionStatus.ACTIVE, endDate: inDays(5) } }), NOW)).toBe(true);
  });
  it('approved seller with expired active subscription => hidden', () => {
    expect(isStorePubliclyVisible(shop({ sub: { status: SubscriptionStatus.ACTIVE, endDate: inDays(-2) } }), NOW)).toBe(false);
  });
  it('stored status still ACTIVE but endDate passed (cron has not run) => hidden', () => {
    const s = shop({ sub: { status: SubscriptionStatus.ACTIVE, endDate: new Date(NOW.getTime() - 1) } });
    expect(isStorePubliclyVisible(s, NOW)).toBe(false);
  });
  it('endDate exactly equal to now => hidden (must be strictly after)', () => {
    expect(isStorePubliclyVisible(shop({ sub: { endDate: NOW } }), NOW)).toBe(false);
  });
  it('rejected seller with active subscription => hidden', () => {
    const s = shop({ owner: { sellerStatus: SellerStatus.REJECTED }, sub: { status: SubscriptionStatus.ACTIVE } });
    expect(isStorePubliclyVisible(s, NOW)).toBe(false);
  });
  it('suspended seller with active subscription => hidden', () => {
    const s = shop({ owner: { sellerStatus: SellerStatus.SUSPENDED }, sub: { status: SubscriptionStatus.ACTIVE } });
    expect(isStorePubliclyVisible(s, NOW)).toBe(false);
  });
  it('unapproved (pending) seller => hidden', () => {
    expect(isStorePubliclyVisible(shop({ owner: { sellerStatus: SellerStatus.PENDING } }), NOW)).toBe(false);
  });
  it('suspended user account => hidden', () => {
    expect(isStorePubliclyVisible(shop({ owner: { status: UserStatus.SUSPENDED } }), NOW)).toBe(false);
  });
  it('suspended / expired subscription status => hidden', () => {
    expect(isStorePubliclyVisible(shop({ sub: { status: SubscriptionStatus.SUSPENDED } }), NOW)).toBe(false);
    expect(isStorePubliclyVisible(shop({ sub: { status: SubscriptionStatus.EXPIRED } }), NOW)).toBe(false);
  });
  it('trial that has not started (no endDate) => hidden', () => {
    const s = shop({ sub: { endDate: null } });
    expect(isStorePubliclyVisible(s, NOW)).toBe(false);
    expect(hiddenReasons(s, NOW)).toEqual(['SUBSCRIPTION_NOT_STARTED']);
  });
  it('no subscription row => hidden', () => {
    expect(isStorePubliclyVisible(shop({ sub: null }), NOW)).toBe(false);
  });
  it('inactive or deleted shop => hidden', () => {
    expect(isStorePubliclyVisible(shop({ shop: { status: ShopStatus.INACTIVE } }), NOW)).toBe(false);
    expect(isStorePubliclyVisible(shop({ shop: { deletedAt: NOW } }), NOW)).toBe(false);
  });
});
