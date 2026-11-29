import type { MetadataRoute } from 'next';
import { serverApi } from '@/lib/api-server';
import { SITE_URL } from '@/lib/seo';
import type { Paginated, ProductSummary, Shop } from '@/types/api';

// Sitemaps are limited to 50,000 URLs. Beyond ~2,000 stores/products, split into a sitemap index (generateSitemaps).
const MAX_SHOP_PAGES = 8;     // 8 x 50 = 400 stores
const MAX_PRODUCT_PAGES = 20; // 20 x 50 = 1000 products

async function pages<T>(path: string, maxPages: number): Promise<T[]> {
  const first = await serverApi<Paginated<T>>(path, { page: 1, limit: 50 });
  if (!first) return [];
  const total = Math.min(first.totalPages, maxPages);
  const rest = await Promise.all(Array.from({ length: Math.max(0, total - 1) }, (_, i) => serverApi<Paginated<T>>(path, { page: i + 2, limit: 50 })));
  return [first, ...rest].flatMap((p) => p?.data ?? []);
}

/** Only publicly visible stores and products are listed, because the API itself only returns those. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [shops, products] = await Promise.all([pages<Shop>('/shops', MAX_SHOP_PAGES), pages<ProductSummary>('/products', MAX_PRODUCT_PAGES)]);
  return [
    { url: SITE_URL, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE_URL}/search`, changeFrequency: 'daily', priority: 0.7 },
    ...shops.map((s) => ({ url: `${SITE_URL}/shops/${s.slug}`, changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${SITE_URL}/shops/${p.shop.slug}/products/${p.slug}`, changeFrequency: 'weekly' as const, priority: 0.6 })),
  ];
}
