/** Pure helpers for contact links, Persian numerals and safe redirects. */
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export const toFa = (value: number | string): string => String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

/** Normalises Persian/Arabic digits, +98 / 0098 / 98 prefixes to the 09XXXXXXXXX form. */
export function normalizePhone(input: string): string {
  let s = input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\d+]/g, '');
  if (s.startsWith('+98')) s = '0' + s.slice(3);
  else if (s.startsWith('0098')) s = '0' + s.slice(4);
  else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2);
  else if (s.length === 10 && s.startsWith('9')) s = '0' + s;
  return s;
}

const international = (phone: string): string => `98${normalizePhone(phone).slice(1)}`;

export const telLink = (phone: string): string => `tel:+${international(phone)}`;
export const whatsappLink = (number: string): string => `https://wa.me/${international(number)}`;
/** Opens the phone's installed maps app (Neshan, Balad, Google Maps...). */
export const geoLink = (lat: number, lng: number): string => `geo:${lat},${lng}`;
export const osmLink = (lat: number, lng: number): string =>
  `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;

/** Only same-site relative paths are allowed as a post-login destination (prevents open redirects). */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next;
}

export const DAY_LABELS: Record<string, string> = {
  sat: 'شنبه', sun: 'یکشنبه', mon: 'دوشنبه', tue: 'سه‌شنبه', wed: 'چهارشنبه', thu: 'پنجشنبه', fri: 'جمعه',
};
export const DAY_ORDER = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'] as const;

export function workingHoursRows(hours: Record<string, string> | null): { day: string; label: string; value: string }[] {
  if (!hours) return [];
  return DAY_ORDER.filter((d) => hours[d]).map((d) => ({ day: d, label: DAY_LABELS[d], value: hours[d] }));
}

/** Where each role lands after signing in (unless they were sent to a specific page). */
export function homeFor(role: 'CUSTOMER' | 'SELLER' | 'ADMIN'): string {
  return role === 'ADMIN' ? '/admin' : role === 'SELLER' ? '/seller' : '/';
}
