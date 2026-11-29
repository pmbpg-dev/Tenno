/**
 * Dates are stored in UTC. Reports bucket by the store owner's local day (Iran has used a fixed UTC+03:30 since 2022),
 * so "today" in a dashboard matches the owner's calendar day instead of the UTC one.
 */
const OFFSET_MS = (3 * 60 + 30) * 60_000;
const DAY_MS = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' of the local calendar day containing this instant. */
export function localDate(now: Date): string {
  const d = new Date(now.getTime() + OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The UTC instant at which the local day 'YYYY-MM-DD' begins. */
export function startOfLocalDay(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) - OFFSET_MS);
}

/** The last `n` local days ending today, oldest first. */
export function lastLocalDates(now: Date, n: number): string[] {
  const todayStart = Date.parse(`${localDate(now)}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(todayStart - (n - 1 - i) * DAY_MS);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
}

/** The last `n` local months ending this month, oldest first, as 'YYYY-MM'. */
export function lastLocalMonths(now: Date, n: number): string[] {
  const local = new Date(now.getTime() + OFFSET_MS);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  });
}

export const startOfLocalMonth = (month: string): Date => startOfLocalDay(`${month}-01`);
