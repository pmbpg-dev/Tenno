import type { Paginated, SellerStatus, StoreType } from './api';

export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'SUSPENDED';
export type PlanType = 'TRIAL' | 'ONE_MONTH' | 'SIX_MONTHS' | 'TWELVE_MONTHS';
export type ReportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
export type ReportReason = 'INAPPROPRIATE_CONTENT' | 'FAKE_INFORMATION' | 'WRONG_CATEGORY' | 'OTHER';
export type BannerType = 'HERO' | 'PROMOTIONAL' | 'FEATURED_COLLECTION';

export interface SubscriptionView {
  planType: PlanType;
  isTrial: boolean;
  status: SubscriptionStatus;
  startDate: string | null;
  endDate: string | null;
  remainingDays: number;
  remainingSeconds: number;
  productLimit: number;
  serverTime: string;
  activeProductCount?: number;
}

export interface OwnShop {
  id: string;
  slug: string;
  username: string;
  shopName: string;
  description: string | null;
  profileImage: string | null;
  coverImage: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  instagramUrl: string | null;
  telegramUrl: string | null;
  whatsappNumber: string | null;
  workingHours: Record<string, string> | null;
  storeType: StoreType;
  sellerStatus: SellerStatus | null;
  visibility: { isPubliclyVisible: boolean; hiddenReasons: string[] };
}

export interface SellerOverview {
  shop: OwnShop | null;
  subscription: SubscriptionView | null;
  products: { active: number; limit: number } | null;
  stats: {
    rangeDays: number; storeViews: number; productViews: number; totalViews: number; contactClicks: number;
    mapClicks: number; saved: { shops: number; products: number };
  } | null;
}

export interface SellerReport {
  rangeDays: number;
  totals: {
    storeViews: number; productViews: number; totalViews: number; contactClicks: number; phoneClicks: number;
    instagramClicks: number; telegramClicks: number; whatsappClicks: number; mapClicks: number;
  };
  saved: { shops: number; products: number };
  daily: { date: string; views: number; contacts: number }[];
  topProducts: { name: string; slug: string; views: number }[];
}

export interface SellerProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  category: { id: string; name: string; slug: string };
  images: { id: string; imageUrl: string; displayOrder: number }[];
  variants: { id: string; size: string; color: string; quantity: number }[];
}

export interface AdminOverview {
  totals: { users: number; sellers: number; pendingSellers: number; activeSubscriptions: number; expiredSubscriptions: number; products: number; featuredStores: number };
  subscriptionStatus: { trial: number; active: number; expired: number; suspended: number; notStarted: number };
}
export interface AdminGrowth { months: string[]; users: number[]; shops: number[]; products: number[] }

export interface AdminSellerRow {
  id: string; name: string; phone: string; email: string | null; status: 'ACTIVE' | 'SUSPENDED'; sellerStatus: SellerStatus | null; createdAt: string;
  shop: { id: string; shopName: string; slug: string; storeType: StoreType; status: string; productCount: number } | null;
  subscription: { planType: PlanType; status: SubscriptionStatus; endDate: string | null; remainingDays: number } | null;
}
export interface AdminSellerDetail {
  id: string; name: string; phone: string; email: string | null; status: 'ACTIVE' | 'SUSPENDED'; sellerStatus: SellerStatus | null; createdAt: string;
  shop: { id: string; shopName: string; slug: string; storeType: StoreType; featuredOrder: number | null; address: string; phone: string } | null;
  subscription: SubscriptionView;
  notes: { id: string; body: string; authorId: string; createdAt: string }[];
}
export interface HistoryRow {
  id: string; action: string; adminId: string | null; previousEndDate: string | null; newEndDate: string | null;
  previousStatus: SubscriptionStatus | null; newStatus: SubscriptionStatus | null; daysAdded: number; daysRemoved: number; note: string | null; createdAt: string;
}
export interface AdminUserRow {
  id: string; name: string; phone: string; email: string | null; role: 'CUSTOMER' | 'SELLER' | 'ADMIN'; status: 'ACTIVE' | 'SUSPENDED'; sellerStatus: SellerStatus | null; createdAt: string;
}
export interface AdminSubscriptionRow {
  sellerId: string; sellerName: string; phone: string; sellerStatus: SellerStatus | null; shop: { shopName: string; slug: string } | null;
  planType: PlanType; status: SubscriptionStatus; startDate: string | null; endDate: string | null; remainingDays: number;
}
export interface AdminCategory { id: string; name: string; slug: string; displayOrder: number; isActive: boolean; _count: { products: number } }
export interface AdminCollection {
  id: string; slug: string; title: string; description: string | null; imageUrl: string | null; categoryId: string | null;
  displayOrder: number; isActive: boolean; category: { name: string; slug: string } | null;
}
export interface AdminBanner {
  id: string; type: BannerType; title: string; description: string | null; imageUrl: string; ctaLabel: string | null; linkUrl: string | null;
  displayOrder: number; isActive: boolean;
}
export interface AdminReport {
  id: string; targetType: 'SHOP' | 'PRODUCT'; targetId: string; reason: ReportReason; details: string | null; status: ReportStatus;
  resolution: string | null; createdAt: string; reporter: { id: string; name: string; phone: string };
  target: { label: string; shopSlug: string; productSlug: string | null } | null;
}
export interface PublicBanner { id: string; type: BannerType; title: string; description: string | null; imageUrl: string; ctaLabel: string | null; linkUrl: string | null }
export interface PublicCollection { slug: string; title: string; description: string | null; imageUrl: string | null; category: { slug: string; name: string } | null }

export type { Paginated };
