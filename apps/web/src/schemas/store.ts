import { z } from 'zod';

export const DAYS = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const;

const coord = (min: number, max: number) =>
  z.string().trim().refine((v) => v === '' || (/^-?\d+(\.\d+)?$/.test(v) && Number(v) >= min && Number(v) <= max), 'عدد معتبر وارد کنید');

const baseShape = {
  shopName: z.string().trim().min(2, 'نام فروشگاه را وارد کنید').max(80),
  description: z.string().trim().max(1000),
  address: z.string().trim().min(5, 'نشانی را کامل وارد کنید').max(300),
  phone: z.string().trim().regex(/^[0-9۰-۹]{10,11}$/, 'تلفن معتبر نیست (مثال: ۰۸۶۳۳۳۳۳۳۳۳ یا ۰۹۱۲۱۲۳۴۵۶۷)'),
  latitude: coord(-90, 90),
  longitude: coord(-180, 180),
  instagramUrl: z.string().trim().refine((v) => v === '' || /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._/-]{1,100}$/.test(v), 'لینک باید با https://instagram.com/ شروع شود'),
  telegramUrl: z.string().trim().refine((v) => v === '' || /^https:\/\/t\.me\/[A-Za-z0-9_/-]{1,100}$/.test(v), 'لینک باید با https://t.me/ شروع شود'),
  whatsappNumber: z.string().trim().refine((v) => v === '' || /^[0-9۰-۹]{11}$/.test(v), 'شماره موبایل معتبر وارد کنید'),
  hours: z.object(Object.fromEntries(DAYS.map((d) => [d, z.string().trim().max(40)])) as Record<(typeof DAYS)[number], z.ZodString>),
};

const bothOrNone = (v: { latitude: string; longitude: string }) => (v.latitude === '') === (v.longitude === '');
const BOTH = { message: 'عرض و طول جغرافیایی را با هم وارد کنید', path: ['longitude'] };

export const storeUpdateSchema = z.object(baseShape).refine(bothOrNone, BOTH);
export const storeCreateSchema = z
  .object({ ...baseShape, username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, 'فقط حروف انگلیسی کوچک، عدد و _ (۳ تا ۳۰ نویسه)') })
  .refine(bothOrNone, BOTH);

export type StoreFormValues = z.infer<typeof storeCreateSchema>;

/**
 * Form values to API body. Empty optional fields become null on update, which tells the API to CLEAR them
 * (undefined would leave the old value in place). Required fields are always sent.
 */
export function toStorePayload(v: Omit<StoreFormValues, 'username'> & { username?: string }, mode: 'create' | 'update') {
  const empty = mode === 'update' ? null : undefined;
  const text = (s: string) => (s === '' ? empty : s);
  const hoursFilled = Object.fromEntries(Object.entries(v.hours).filter(([, val]) => val !== ''));
  return {
    ...(mode === 'create' ? { username: v.username } : {}),
    shopName: v.shopName,
    address: v.address,
    phone: v.phone,
    description: text(v.description),
    instagramUrl: text(v.instagramUrl),
    telegramUrl: text(v.telegramUrl),
    whatsappNumber: text(v.whatsappNumber),
    latitude: v.latitude === '' ? empty : Number(v.latitude),
    longitude: v.longitude === '' ? empty : Number(v.longitude),
    workingHours: Object.keys(hoursFilled).length ? hoursFilled : empty,
  };
}
