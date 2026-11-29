import { describe, expect, it } from 'vitest';
import { homeFor, normalizePhone, safeNext, telLink, toFa, whatsappLink, workingHoursRows } from './links';

describe('phone helpers', () => {
  it('normalises every common Iranian format', () => {
    for (const input of ['09121234567', '+989121234567', '00989121234567', '9121234567', '۰۹۱۲۱۲۳۴۵۶۷', '0912 123-4567']) {
      expect(normalizePhone(input)).toBe('09121234567');
    }
  });
  it('builds tel and WhatsApp links', () => {
    expect(telLink('09121234567')).toBe('tel:+989121234567');
    expect(whatsappLink('0912 123 4567')).toBe('https://wa.me/989121234567');
  });
});

describe('safeNext', () => {
  it('allows same-site paths', () => {
    expect(safeNext('/saved')).toBe('/saved');
    expect(safeNext('/shops/a?page=2')).toBe('/shops/a?page=2');
  });
  it('rejects open-redirect attempts', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', '', null, undefined]) {
      expect(safeNext(bad as string | null | undefined)).toBe('/');
    }
  });
});

describe('formatting', () => {
  it('converts digits to Persian', () => expect(toFa(1405)).toBe('۱۴۰۵'));
  it('orders working hours Saturday-first and skips empty days', () => {
    const rows = workingHoursRows({ fri: 'تعطیل', sat: '09:00-21:00', mon: '' });
    expect(rows.map((r) => r.day)).toEqual(['sat', 'fri']);
  });
  it('returns nothing without hours', () => expect(workingHoursRows(null)).toEqual([]));
});

describe('homeFor', () => {
  it('sends each role to its own area', () => {
    expect(homeFor('ADMIN')).toBe('/admin');
    expect(homeFor('SELLER')).toBe('/seller');
    expect(homeFor('CUSTOMER')).toBe('/');
  });
});
