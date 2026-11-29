import { expect, test, type Page } from '@playwright/test';
import { ADMIN, PASSWORD, uiLogin, unique } from './helpers';

/**
 * The seller and admin panels must be usable on a phone: no sideways scrolling on any page, tables turn into cards,
 * and the menu is a drawer. Runs on the desktop and the phone project (see playwright.config.ts).
 */
const ADMIN_PAGES = ['/admin', '/admin/sellers', '/admin/users', '/admin/subscriptions', '/admin/categories', '/admin/collections', '/admin/banners', '/admin/reports', '/admin/analytics'];
const SELLER_PAGES = ['/seller', '/seller/products', '/seller/products/new', '/seller/store', '/seller/analytics', '/seller/subscription'];

const SELLER_NAV_ITEMS = 6; // dashboard, products, store, analytics, subscription, profile
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const isPhone = (info: { project: { name: string } }) => info.project.name === 'mobile';

async function visitAll(page: Page, urls: string[]) {
  for (const url of urls) {
    await page.goto(url);
    await page.waitForLoadState('networkidle');
    expect(await overflow(page), `${url} scrolls sideways`).toBeLessThanOrEqual(0);
  }
}

test.describe('admin panel', () => {
  test.skip(!ADMIN.password, 'Set E2E_ADMIN_PASSWORD to the seeded admin password.');

  test.beforeEach(async ({ page }) => {
    await uiLogin(page, ADMIN.phone, ADMIN.password);
  });

  test('no page scrolls sideways', async ({ page }) => {
    await visitAll(page, ADMIN_PAGES);
  });

  test('the menu is a drawer on phones and a sidebar on desktop', async ({ page }, info) => {
    await page.goto('/admin');
    const menuButton = page.getByRole('button', { name: 'باز کردن منو' });
    if (isPhone(info)) {
      await expect(menuButton).toBeVisible();
      expect(await menuButton.boundingBox().then((b) => b!.height)).toBeGreaterThanOrEqual(44);
      await menuButton.click();
      const drawer = page.getByRole('dialog');
      await expect(drawer.getByRole('link')).toHaveCount(ADMIN_PAGES.length);
      await drawer.getByRole('link', { name: 'کاربران' }).click();
      await expect(page).toHaveURL(/\/admin\/users/);
      await expect(drawer).toBeHidden(); // closes after choosing a page
    } else {
      await expect(menuButton).toBeHidden();
      await expect(page.getByRole('navigation', { name: 'پنل مدیریت' }).getByRole('link')).toHaveCount(ADMIN_PAGES.length);
    }
  });

  test('tables become labelled cards on phones and stay tables on desktop', async ({ page }, info) => {
    await page.goto('/admin/users');
    await expect(page.getByRole('row').nth(1)).toBeVisible(); // the seeded admin is always listed
    const headerDisplay = await page.locator('thead').evaluate((el) => getComputedStyle(el).display);
    const firstCell = page.locator('tbody td').first();
    if (isPhone(info)) {
      expect(headerDisplay).toBe('none');
      expect(await firstCell.getAttribute('data-label')).toBeTruthy(); // each value shows its column title
      expect(await firstCell.evaluate((el) => getComputedStyle(el).display)).toBe('flex');
    } else {
      expect(headerDisplay).not.toBe('none');
      expect(await firstCell.evaluate((el) => getComputedStyle(el).display)).toBe('table-cell');
    }
  });

  test('charts fit the screen and keep readable text', async ({ page }) => {
    await page.goto('/admin/analytics');
    const svg = page.locator('figure svg').first();
    await expect(svg).toBeVisible();
    const box = await svg.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    const fontSize = await svg.locator('text').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeGreaterThanOrEqual(10); // drawn at real size, not scaled down with the page
  });
});

test.describe('seller panel', () => {
  test('no page scrolls sideways', async ({ page, request }) => {
    const phone = unique.phone(7);
    const reg = await request.post('/api/v1/auth/register', { data: { name: 'فروشنده واکنش‌گرا', phone, password: PASSWORD, role: 'SELLER' } });
    expect([201, 409]).toContain(reg.status()); // 409: the same run registered it already
    await uiLogin(page, phone, PASSWORD);
    await visitAll(page, SELLER_PAGES);
  });

  test('the drawer lists all six sections', async ({ page, request }, info) => {
    test.skip(!isPhone(info), 'the drawer only exists on phones');
    const phone = unique.phone(8);
    await request.post('/api/v1/auth/register', { data: { name: 'فروشنده منو', phone, password: PASSWORD, role: 'SELLER' } });
    await uiLogin(page, phone, PASSWORD);
    await page.goto('/seller');
    await page.getByRole('button', { name: 'باز کردن منو' }).click();
    await expect(page.getByRole('dialog').getByRole('link')).toHaveCount(SELLER_NAV_ITEMS);
  });
});
