import { describe, expect, it } from 'vitest';
import { shopJsonLd } from './seo';
import type { Shop } from '@/types/api';

const shop = {
  id: '1', slug: 'kian', username: 'kian', shopName: 'کیان', description: null, profileImage: null, coverImage: null, address: 'ساوه، میدان امام',
  city: 'SAVEH', latitude: 35.02, longitude: 50.35, phone: '08633333333', instagramUrl: null, telegramUrl: null, whatsappNumber: null,
  workingHours: { sat: '09:00-21:00', fri: 'تعطیل', mon: '9:30 - 20:00' }, storeType: 'NORMAL', isVerified: true,
} as Shop;
type Ld = { '@type': string; geo: { latitude: number }; address: { addressCountry: string }; openingHoursSpecification: { dayOfWeek: string }[] };

describe('shopJsonLd', () => {
  it('describes the store as a local business with its location', () => {
    const j = shopJsonLd(shop) as unknown as Ld;
    expect(j['@type']).toBe('ClothingStore');
    expect(j.geo.latitude).toBe(35.02);
    expect(j.address.addressCountry).toBe('IR');
  });
  it('keeps only machine-readable opening hours and normalises them', () => {
    const hours = (shopJsonLd(shop) as unknown as Ld).openingHoursSpecification;
    expect(hours.map((h) => h.dayOfWeek)).toEqual(['Saturday', 'Monday']);
    expect(hours[1]).toEqual({ '@type': 'OpeningHoursSpecification', dayOfWeek: 'Monday', opens: '09:30', closes: '20:00' });
  });
  it('omits geo and hours when unknown', () => {
    const j = shopJsonLd({ ...shop, latitude: null, longitude: null, workingHours: null }) as Record<string, unknown>;
    expect('geo' in j).toBe(false);
    expect('openingHoursSpecification' in j).toBe(false);
  });
});
