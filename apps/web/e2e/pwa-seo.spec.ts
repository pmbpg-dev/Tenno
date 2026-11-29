import { expect, test } from '@playwright/test';
import { fa } from '../src/constants/fa';

test.describe('installable app', () => {
  test('manifest is valid and its icons exist', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.ok()).toBeTruthy();
    const m = await res.json();
    expect(m).toMatchObject({ display: 'standalone', dir: 'rtl', lang: 'fa', start_url: '/' });
    const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(m.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true);
    for (const icon of m.icons) {
      const r = await request.get(icon.src);
      expect(r.ok(), icon.src).toBeTruthy();
      expect(r.headers()['content-type']).toContain('image/png');
    }
  });

  test('service worker file is never served from a stale cache, and the offline page exists', async ({ request }) => {
    const sw = await request.get('/sw.js');
    expect(sw.ok()).toBeTruthy();
    expect(sw.headers()['cache-control']).toContain('no-cache');
    expect(await sw.text()).toContain('PRIVATE_PREFIXES'); // the safety list that keeps private pages out of the cache
    const offline = await request.get('/offline.html');
    expect(offline.ok()).toBeTruthy();
    expect(await offline.text()).toContain('به اینترنت وصل نیستید');
  });

  // The worker is only registered in production builds (E2E_PROD=1 with `next start`).
  test('works offline for visited public pages, but never serves private pages or API data from the cache', async ({ page, context }) => {
    test.skip(!process.env.E2E_PROD, 'needs a production build');
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // now controlled by the worker, which stores the page
    await expect(page.getByRole('heading', { name: fa.home.heroTitle })).toBeVisible();

    await context.setOffline(true);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: fa.home.heroTitle })).toBeVisible(); // a visited public page still opens

    await page.goto('/saved'); // private area: never cached, friendly offline page instead
    await expect(page.getByText('به اینترنت وصل نیستید')).toBeVisible();
    const apiResult = await page.evaluate(() => fetch('/api/v1/categories').then(() => 'served').catch(() => 'failed'));
    expect(apiResult).toBe('failed'); // API responses are never cached, so visibility rules cannot be bypassed offline
    await context.setOffline(false);
  });
});

test.describe('search engines', () => {
  test('robots.txt keeps private areas out and points to the sitemap', async ({ request }) => {
    const txt = await (await request.get('/robots.txt')).text();
    for (const path of ['/admin', '/seller', '/profile', '/saved', '/api/']) expect(txt).toContain(`Disallow: ${path}`);
    expect(txt).toContain('Sitemap:');
  });

  test('sitemap.xml lists the public pages', async ({ request }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.ok()).toBeTruthy();
    const xml = await res.text();
    expect(xml).toContain('<urlset');
    expect(xml).toContain('/search');
    expect(xml).not.toContain('/admin');
  });

  test('the home page has the metadata search engines and social networks read', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/تنو/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /og\.png/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(JSON.parse(ld!)['@type']).toBe('WebSite');
  });

  test('private pages ask not to be indexed', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });

  test('unknown or hidden stores return a real 404', async ({ page }) => {
    const res = await page.goto('/shops/this_store_does_not_exist');
    expect(res!.status()).toBe(404);
  });

  test('security headers are set', async ({ request }) => {
    const h = (await request.get('/')).headers();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['referrer-policy']).toBeTruthy();
  });
});
