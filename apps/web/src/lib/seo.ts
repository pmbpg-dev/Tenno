import type { ProductDetail, Shop } from '@/types/api';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const DAY_SCHEMA: Record<string, string> = { sat: 'Saturday', sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday' };

/** schema.org ClothingStore for a store page (address, phone, location, opening hours when they are plain "HH:MM-HH:MM"). */
export function shopJsonLd(shop: Shop): Record<string, unknown> {
  const hours = Object.entries(shop.workingHours ?? {}).flatMap(([day, value]) => {
    const m = /^(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})$/.exec(value.trim());
    return m && DAY_SCHEMA[day]
      ? [{ '@type': 'OpeningHoursSpecification', dayOfWeek: DAY_SCHEMA[day], opens: `${m[1].padStart(2, '0')}:${m[2]}`, closes: `${m[3].padStart(2, '0')}:${m[4]}` }]
      : [];
  });
  return {
    '@context': 'https://schema.org',
    '@type': 'ClothingStore',
    name: shop.shopName,
    url: `${SITE_URL}/shops/${shop.slug}`,
    ...(shop.description ? { description: shop.description } : {}),
    ...(shop.coverImage || shop.profileImage ? { image: shop.coverImage ?? shop.profileImage } : {}),
    telephone: shop.phone,
    address: { '@type': 'PostalAddress', streetAddress: shop.address, addressLocality: 'ساوه', addressCountry: 'IR' },
    ...(shop.latitude !== null && shop.longitude !== null ? { geo: { '@type': 'GeoCoordinates', latitude: shop.latitude, longitude: shop.longitude } } : {}),
    ...(hours.length ? { openingHoursSpecification: hours } : {}),
    ...(shop.instagramUrl || shop.telegramUrl ? { sameAs: [shop.instagramUrl, shop.telegramUrl].filter(Boolean) } : {}),
  };
}

/** Product + breadcrumb. There is deliberately no "offers": TENNO does not sell, the store does. */
export function productJsonLd(product: ProductDetail, shopSlug: string, productSlug: string): Record<string, unknown>[] {
  const url = `${SITE_URL}/shops/${shopSlug}/products/${productSlug}`;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      url,
      ...(product.description ? { description: product.description } : {}),
      ...(product.images.length ? { image: product.images.map((i) => i.imageUrl) } : {}),
      category: product.category.name,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'تنو', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: product.shop.shopName, item: `${SITE_URL}/shops/${shopSlug}` },
        { '@type': 'ListItem', position: 3, name: product.name, item: url },
      ],
    },
  ];
}
