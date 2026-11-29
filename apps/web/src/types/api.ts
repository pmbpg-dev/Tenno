/** Shapes returned by the TENNO API (see the NestJS response mappers). */
export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type StoreType = 'NORMAL' | 'FEATURED' | 'PREMIUM';
export type Role = 'CUSTOMER' | 'SELLER' | 'ADMIN';
export type SellerStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export interface Shop {
  id: string;
  slug: string;
  username: string;
  shopName: string;
  description: string | null;
  profileImage: string | null;
  coverImage: string | null;
  address: string;
  city: 'SAVEH';
  latitude: number | null;
  longitude: number | null;
  phone: string;
  instagramUrl: string | null;
  telegramUrl: string | null;
  whatsappNumber: string | null;
  workingHours: Record<string, string> | null;
  storeType: StoreType;
  isVerified: boolean;
}

export interface ProductSummary {
  id: string;
  slug: string;
  name: string;
  image: string | null;
  inStock: boolean;
  category: { name: string; slug: string };
  shop: { slug: string; shopName: string; profileImage: string | null };
}

export interface ProductDetail {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  inStock: boolean;
  category: { name: string; slug: string };
  images: { imageUrl: string; displayOrder: number }[];
  variants: { size: string; color: string; inStock: boolean }[];
  shop: { slug: string; shopName: string; profileImage: string | null; address: string; isVerified: boolean };
}

export interface SessionUser {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  role: Role;
  sellerStatus: SellerStatus | null;
}
