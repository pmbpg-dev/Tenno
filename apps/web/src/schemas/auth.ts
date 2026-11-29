import { z } from 'zod';
import { normalizePhone } from '@/lib/links';

/** Frontend validation for fast feedback. The API validates everything again; it is the authority. */
export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'شماره موبایل یا ایمیل را وارد کنید').max(254),
  password: z.string().min(1, 'رمز عبور را وارد کنید').max(128),
});
export type LoginValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'نام را وارد کنید').max(80),
  phone: z
    .string()
    .trim()
    .refine((v) => /^09\d{9}$/.test(normalizePhone(v)), 'شماره موبایل معتبر نیست (مثال: ۰۹۱۲۱۲۳۴۵۶۷)'),
  email: z.string().trim().max(254).email('ایمیل معتبر نیست').optional().or(z.literal('')),
  password: z.string().min(8, 'رمز عبور حداقل ۸ نویسه باشد').max(128),
  role: z.enum(['CUSTOMER', 'SELLER']),
});
export type RegisterValues = z.infer<typeof registerSchema>;
