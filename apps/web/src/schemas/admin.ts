import { z } from 'zod';

const note = z.string().trim().min(3, 'دلیل را بنویسید (حداقل ۳ نویسه)').max(500);
const slug = z.string().trim().refine((v) => v === '' || /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v), 'فقط حروف کوچک انگلیسی، عدد و خط تیره');

export const adjustTimeSchema = z.object({
  days: z.string().trim().regex(/^-?\d+$/, 'عدد صحیح وارد کنید').refine((v) => Number(v) !== 0, 'صفر مجاز نیست').refine((v) => Math.abs(Number(v)) <= 3650, 'حداکثر ۳۶۵۰ روز'),
  note,
});
export const expirySchema = z.object({ endDate: z.string().min(1, 'تاریخ و ساعت را وارد کنید'), note });
export const subStatusSchema = z.object({ status: z.enum(['TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED']), note });
export const activatePlanSchema = z.object({ planType: z.enum(['ONE_MONTH', 'SIX_MONTHS', 'TWELVE_MONTHS']), note: z.string().trim().max(500) });
export const noteSchema = z.object({ body: z.string().trim().min(1, 'یادداشت را بنویسید').max(2000) });
export const storeTypeSchema = z.object({
  storeType: z.enum(['NORMAL', 'FEATURED', 'PREMIUM']),
  featuredOrder: z.string().trim().refine((v) => v === '' || (/^\d{1,4}$/.test(v)), 'عدد بین ۰ تا ۹۹۹۹'),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'نام را وارد کنید').max(40),
  slug,
  isActive: z.boolean(),
});

export const collectionSchema = z.object({
  title: z.string().trim().min(1, 'عنوان را وارد کنید').max(60),
  slug,
  description: z.string().trim().max(200),
  categoryId: z.string(), // '' = none
  isActive: z.boolean(),
});

const link = z.string().trim().refine((v) => v === '' || /^(\/(?!\/)[^\s<>"']*|https:\/\/[^\s<>"']+)$/.test(v), 'مسیر داخلی (مثل /search) یا آدرس https وارد کنید');
export const bannerSchema = z.object({
  type: z.enum(['HERO', 'PROMOTIONAL', 'FEATURED_COLLECTION']),
  title: z.string().trim().min(1, 'عنوان را وارد کنید').max(80),
  description: z.string().trim().max(200),
  ctaLabel: z.string().trim().max(30),
  linkUrl: link,
  isActive: z.boolean(),
});

export const reportReviewSchema = z.object({
  status: z.enum(['IN_REVIEW', 'RESOLVED', 'DISMISSED']),
  resolution: z.string().trim().max(1000),
});

export const reportCreateSchema = z
  .object({
    reason: z.enum(['INAPPROPRIATE_CONTENT', 'FAKE_INFORMATION', 'WRONG_CATEGORY', 'OTHER']),
    details: z.string().trim().max(1000),
  })
  .refine((v) => v.reason !== 'OTHER' || v.details.length >= 5, { message: 'برای «سایر» توضیحات لازم است (حداقل ۵ نویسه)', path: ['details'] });
