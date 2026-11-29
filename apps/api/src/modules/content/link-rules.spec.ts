import { isOurContentKey, isSafeLink } from './link-rules';

describe('isSafeLink', () => {
  it('accepts internal paths and https URLs', () => {
    expect(isSafeLink('/search?categorySlug=men')).toBe(true);
    expect(isSafeLink('/shops/urban_wear')).toBe(true);
    expect(isSafeLink('https://example.com/page?a=1')).toBe(true);
  });
  it('rejects scripts, protocol-relative, http, data and whitespace tricks', () => {
    for (const bad of ['javascript:alert(1)', '//evil.com', 'http://example.com', 'data:text/html,x', '/ok path', '', 'ftp://x.com', '/<script>']) {
      expect(isSafeLink(bad)).toBe(false);
    }
  });
});

describe('isOurContentKey', () => {
  it('only accepts keys under content/', () => {
    expect(isOurContentKey('content/banner/abc.webp')).toBe(true);
    expect(isOurContentKey('products/x/y.webp')).toBe(false);
    expect(isOurContentKey('content/../secrets')).toBe(false);
    expect(isOurContentKey(null)).toBe(false);
  });
});
