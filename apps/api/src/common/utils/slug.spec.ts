import { productSlug, slugify } from './slug';

describe('slugify', () => {
  it('lowercases and hyphenates', () => expect(slugify('Red Hoodie!! (XL)')).toBe('red-hoodie-xl'));
  it('strips accents', () => expect(slugify('Café Été')).toBe('cafe-ete'));
  it('returns empty for non-latin names', () => expect(slugify('پیراهن مردانه')).toBe(''));
  it('caps length without trailing hyphen', () => {
    const s = slugify('a'.repeat(39) + ' bbbbbbb');
    expect(s.length <= 40).toBe(true);
    expect(s.endsWith('-')).toBe(false);
  });
});

describe('productSlug', () => {
  it('uses a fallback base and a random suffix', () => {
    const a = productSlug('پیراهن');
    expect(/^item-[0-9a-f]{8}$/.test(a)).toBe(true);
    expect(a === productSlug('پیراهن')).toBe(false);
  });
});
