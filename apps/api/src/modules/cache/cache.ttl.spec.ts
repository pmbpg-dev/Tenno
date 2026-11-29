import { clipTtlSeconds, earliest } from './cache.ttl';

const NOW = new Date('2026-10-17T12:00:00Z');
const inSec = (s: number) => new Date(NOW.getTime() + s * 1000);

describe('clipTtlSeconds', () => {
  it('uses the maximum when nothing can expire', () => expect(clipTtlSeconds(60, undefined, NOW)).toBe(60));
  it('never exceeds the time until the soonest expiry', () => expect(clipTtlSeconds(60, inSec(20), NOW)).toBe(20));
  it('keeps the maximum when expiry is far away', () => expect(clipTtlSeconds(60, inSec(86_400), NOW)).toBe(60));
  it('does not cache when expiry is under a second away or already past', () => {
    expect(clipTtlSeconds(60, inSec(0.5), NOW)).toBe(0);
    expect(clipTtlSeconds(60, inSec(-5), NOW)).toBe(0);
  });
});

describe('earliest', () => {
  it('picks the minimum date and ignores nulls', () => {
    expect(earliest([inSec(50), null, inSec(10), undefined])?.getTime()).toBe(inSec(10).getTime());
  });
  it('returns undefined for no dates', () => expect(earliest([null, undefined])).toBe(undefined));
});
