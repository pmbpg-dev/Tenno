import { describe, expect, it } from 'vitest';
import { storeCreateSchema, storeUpdateSchema, toStorePayload } from './store';

const hours = { sat: '', sun: '', mon: '', tue: '', wed: '', thu: '', fri: '' };
const base = {
  shopName: 'پوشاک کیان', description: '', address: 'ساوه، خیابان امام', phone: '08633333333', latitude: '', longitude: '',
  instagramUrl: '', telegramUrl: '', whatsappNumber: '', hours,
};

describe('store schemas', () => {
  it('accepts a minimal valid store', () => {
    expect(storeCreateSchema.safeParse({ ...base, username: 'Kian_Wear' }).success).toBe(true);
  });
  it('lower-cases and validates the username on create only', () => {
    const r = storeCreateSchema.safeParse({ ...base, username: 'Kian_Wear' });
    expect(r.success && r.data.username).toBe('kian_wear');
    expect(storeCreateSchema.safeParse({ ...base, username: 'a b' }).success).toBe(false);
    expect(storeUpdateSchema.safeParse(base).success).toBe(true);
  });
  it('needs latitude and longitude together and within range', () => {
    expect(storeUpdateSchema.safeParse({ ...base, latitude: '35.1' }).success).toBe(false);
    expect(storeUpdateSchema.safeParse({ ...base, latitude: '35.1', longitude: '50.3' }).success).toBe(true);
    expect(storeUpdateSchema.safeParse({ ...base, latitude: '95', longitude: '50.3' }).success).toBe(false);
  });
  it('only accepts real Instagram and Telegram links', () => {
    expect(storeUpdateSchema.safeParse({ ...base, instagramUrl: 'https://instagram.com/kian' }).success).toBe(true);
    expect(storeUpdateSchema.safeParse({ ...base, instagramUrl: 'http://evil.com/kian' }).success).toBe(false);
    expect(storeUpdateSchema.safeParse({ ...base, telegramUrl: 'https://t.me/kian' }).success).toBe(true);
  });
});

describe('toStorePayload', () => {
  it('clears empty optional fields with null on update', () => {
    const p = toStorePayload(base, 'update');
    expect(p).toMatchObject({ description: null, instagramUrl: null, latitude: null, longitude: null, workingHours: null });
    expect('username' in p).toBe(false);
  });
  it('omits empty optional fields on create and keeps filled hours only', () => {
    const p = toStorePayload({ ...base, username: 'kian', hours: { ...hours, sat: '09-21' } }, 'create');
    expect(p.description).toBe(undefined);
    expect(p.workingHours).toEqual({ sat: '09-21' });
    expect(p.username).toBe('kian');
  });
  it('turns coordinates into numbers', () => {
    expect(toStorePayload({ ...base, latitude: '35.5', longitude: '50.25' }, 'update')).toMatchObject({ latitude: 35.5, longitude: 50.25 });
  });
});
