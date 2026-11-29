import { textVariants, tokenize } from './search-text';

describe('tokenize', () => {
  it('lowercases, trims and collapses whitespace', () => {
    expect(tokenize('  Red   HOODIE ')).toEqual(['red', 'hoodie']);
  });
  it('removes LIKE wildcards so they cannot widen a search', () => {
    expect(tokenize('100%_off')).toEqual(['100', 'off']);
    expect(tokenize('%%')).toEqual([]);
    expect(tokenize('__')).toEqual([]);
    expect(tokenize('a\\b')).toEqual(['a', 'b']);
  });
  it('converts Persian and Arabic digits', () => {
    expect(tokenize('سایز ۴۲')).toEqual(['سایز', '42']);
  });
  it('treats zero-width non-joiner as a separator', () => {
    expect(tokenize('می\u200cخواهم')).toEqual(['می', 'خواهم']);
  });
  it('deduplicates and caps at 5 tokens', () => {
    expect(tokenize('a a b c d e f g')).toEqual(['a', 'b', 'c', 'd', 'e']);
  });
  it('handles empty input', () => {
    expect(tokenize(undefined)).toEqual([]);
    expect(tokenize('   ')).toEqual([]);
  });
});

describe('textVariants', () => {
  it('returns Persian and Arabic spellings of ی and ک', () => {
    const v = textVariants('کتاب');
    expect(v.includes('کتاب')).toBe(true);
    expect(v.includes('كتاب')).toBe(true);
    expect(textVariants('كيف').includes('کیف')).toBe(true);
  });
  it('returns a single entry for plain latin tokens', () => {
    expect(textVariants('shirt')).toEqual(['shirt']);
  });
});
