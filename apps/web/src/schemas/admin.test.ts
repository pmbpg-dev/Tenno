import { describe, expect, it } from 'vitest';
import { adjustTimeSchema, bannerSchema, categorySchema, reportCreateSchema } from './admin';

describe('adjustTimeSchema', () => {
  it('accepts positive and negative whole days with a reason', () => {
    expect(adjustTimeSchema.safeParse({ days: '30', note: 'جبران' }).success).toBe(true);
    expect(adjustTimeSchema.safeParse({ days: '-5', note: 'اصلاح' }).success).toBe(true);
  });
  it('rejects zero, decimals, absurd values and a missing reason', () => {
    for (const days of ['0', '1.5', 'abc', '99999']) expect(adjustTimeSchema.safeParse({ days, note: 'دلیل' }).success).toBe(false);
    expect(adjustTimeSchema.safeParse({ days: '5', note: '' }).success).toBe(false);
  });
});

describe('categorySchema', () => {
  it('allows an empty slug (auto) but not a malformed one', () => {
    expect(categorySchema.safeParse({ name: 'Men', slug: '', isActive: true }).success).toBe(true);
    expect(categorySchema.safeParse({ name: 'Men', slug: 'Bad Slug', isActive: true }).success).toBe(false);
  });
});

describe('bannerSchema', () => {
  const ok = { type: 'HERO' as const, title: 'Autumn', description: '', ctaLabel: '', linkUrl: '', isActive: true };
  it('only allows internal paths or https links', () => {
    expect(bannerSchema.safeParse({ ...ok, linkUrl: '/search?x=1' }).success).toBe(true);
    expect(bannerSchema.safeParse({ ...ok, linkUrl: 'https://example.com' }).success).toBe(true);
    for (const linkUrl of ['javascript:alert(1)', '//evil.com', 'http://example.com']) expect(bannerSchema.safeParse({ ...ok, linkUrl }).success).toBe(false);
  });
});

describe('reportCreateSchema', () => {
  it('requires details for OTHER', () => {
    expect(reportCreateSchema.safeParse({ reason: 'OTHER', details: '' }).success).toBe(false);
    expect(reportCreateSchema.safeParse({ reason: 'OTHER', details: 'مشکل جدی' }).success).toBe(true);
    expect(reportCreateSchema.safeParse({ reason: 'FAKE_INFORMATION', details: '' }).success).toBe(true);
  });
});
