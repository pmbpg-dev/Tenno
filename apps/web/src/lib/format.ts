import { toFa } from './links';

/** Dates arrive from the API as UTC ISO strings and are shown in the Persian calendar, Tehran time. */
const dateFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeZone: 'Asia/Tehran' });
const dateTimeFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tehran' });
const monthFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', timeZone: 'Asia/Tehran' });

export const formatDate = (iso: string | null | undefined): string => (iso ? dateFmt.format(new Date(iso)) : '—');
export const formatDateTime = (iso: string | null | undefined): string => (iso ? dateTimeFmt.format(new Date(iso)) : '—');

/** 'YYYY-MM' (as sent by the growth API) as a Persian month name. Mid-month avoids timezone edge cases. */
export const formatMonth = (ym: string): string => monthFmt.format(new Date(`${ym}-15T12:00:00Z`));
/** 'YYYY-MM-DD' (a local day from the analytics API) as a short Persian date. */
export const formatDay = (ymd: string): string => dateFmt.format(new Date(`${ymd}T12:00:00Z`));

export const formatNumber = (n: number): string => new Intl.NumberFormat('fa-IR').format(n);

export function remainingLabel(days: number, seconds: number): string {
  if (seconds <= 0) return 'پایان‌یافته';
  if (days <= 1) {
    const hours = Math.max(1, Math.floor(seconds / 3600));
    return `${toFa(hours)} ساعت`;
  }
  return `${toFa(days)} روز`;
}

/** Moves item `index` one step, or returns the same order when it is already at the edge. */
export function moveItem<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const to = index + dir;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** datetime-local value (browser local time) to an ISO UTC string for the API. */
export const localInputToIso = (value: string): string => new Date(value).toISOString();
