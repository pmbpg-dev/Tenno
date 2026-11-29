import { lastLocalDates, lastLocalMonths, localDate, startOfLocalDay, startOfLocalMonth } from './local-dates';

describe('local (Tehran) dates', () => {
  it('moves to the next local day after 20:30 UTC', () => {
    expect(localDate(new Date('2026-10-17T20:29:00Z'))).toBe('2026-10-17');
    expect(localDate(new Date('2026-10-17T20:30:00Z'))).toBe('2026-10-18');
  });
  it('starts a local day at 20:30 UTC the evening before', () => {
    expect(startOfLocalDay('2026-10-18').toISOString()).toBe('2026-10-17T20:30:00.000Z');
  });
  it('lists the last n days oldest first, across a month boundary', () => {
    expect(lastLocalDates(new Date('2026-03-02T12:00:00Z'), 4)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01', '2026-03-02']);
  });
  it('lists the last n months across a year boundary', () => {
    expect(lastLocalMonths(new Date('2026-02-10T12:00:00Z'), 4)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });
  it('the first of a month begins in the previous UTC day', () => {
    expect(startOfLocalMonth('2026-03').toISOString()).toBe('2026-02-28T20:30:00.000Z');
  });
});
