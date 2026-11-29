/**
 * How long a cached public response may live, in whole seconds (0 = do not cache).
 *
 * `validUntil` is the earliest moment the cached data could become wrong without any event
 * (the soonest subscription endDate among the stores it contains). Clipping the TTL to it means a cache entry
 * can NEVER outlive the visibility of a store it shows, even if no invalidation ever fires.
 */
export function clipTtlSeconds(maxSeconds: number, validUntil: Date | undefined, now: Date): number {
  if (!validUntil) return maxSeconds;
  const untilExpiry = Math.floor((validUntil.getTime() - now.getTime()) / 1000);
  return Math.max(0, Math.min(maxSeconds, untilExpiry));
}

export const earliest = (dates: (Date | null | undefined)[]): Date | undefined => {
  const times = dates.filter((d): d is Date => d instanceof Date).map((d) => d.getTime());
  return times.length ? new Date(Math.min(...times)) : undefined;
};
