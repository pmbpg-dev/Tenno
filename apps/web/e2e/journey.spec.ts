import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { dash } from '../src/constants/fa-dashboard';
import { fa } from '../src/constants/fa';
import { ADMIN, PASSWORD, apiLogin, bearer, makePng, uiLogin, unique } from './helpers';

/**
 * One continuous story, run in order: a customer signs up, a seller opens a store, an admin approves it, the seller adds
 * products, the customer finds and saves them, then the admin lets the subscription expire and the store disappears.
 */
test.describe.configure({ mode: 'serial' });

const customerPhone = unique.phone(1);
const sellerPhone = unique.phone(2);
const username = unique.username('e2e_shop');
const productName = `Linen Jacket ${unique.run}`;

let adminContext: BrowserContext;
let admin: Page;
let sellerId = '';
let sellerToken = '';
let adminToken = '';
let categoryId = '';

async function newPage(browser: Browser): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ locale: 'fa-IR', timezoneId: 'Asia/Tehran' });
  return { context, page: await context.newPage() };
}

const toast = (page: Page, text: string) => expect(page.getByText(text).first()).toBeVisible();

test.beforeAll(async ({ browser, playwright, baseURL }) => {
  test.skip(!ADMIN.password, 'Set E2E_ADMIN_PASSWORD to the seeded admin password to run the journey.');
  const request = await playwright.request.newContext({ baseURL });
  adminToken = await apiLogin(request, ADMIN.phone, ADMIN.password);
  const categories = await (await request.get('/api/v1/categories')).json();
  expect(categories.length, 'run `npm run seed` first: at least one category must exist').toBeGreaterThan(0);
  categoryId = categories[0].id;
  ({ context: adminContext, page: admin } = await newPage(browser));
});

test.afterAll(async () => {
  await adminContext?.close();
});

test('a customer registers, must confirm before logging out, and can log in again', async ({ browser }) => {
  const { context, page } = await newPage(browser);
  await page.goto('/register');
  await page.getByLabel(fa.auth.name, { exact: true }).fill('مشتری آزمون');
  await page.getByLabel(fa.auth.phone, { exact: true }).fill(customerPhone);
  await page.getByLabel(fa.auth.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: fa.auth.submitRegister }).click();
  await toast(page, fa.auth.registerSuccess);
  await expect(page).toHaveURL('/');

  await page.goto('/profile');
  await page.getByRole('button', { name: fa.profile.logout }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog.getByText(fa.logout.message)).toBeVisible();
  await dialog.getByRole('button', { name: fa.logout.cancel }).click(); // cancelling must keep the session
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/profile/);

  await page.getByRole('button', { name: fa.profile.logout }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: fa.logout.confirm }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/profile');
  await expect(page).toHaveURL(/\/login/); // the session is really gone

  await uiLogin(page, customerPhone, PASSWORD);
  await expect(page).toHaveURL('/');
  await context.close();
});

test('a seller registers and creates a store that stays hidden until approved', async ({ browser, request }) => {
  const { context, page } = await newPage(browser);
  await page.goto('/register?as=seller');
  await expect(page.getByRole('radio', { name: fa.auth.seller })).toHaveAttribute('aria-checked', 'true');
  await page.getByLabel(fa.auth.name, { exact: true }).fill('فروشنده آزمون');
  await page.getByLabel(fa.auth.phone, { exact: true }).fill(sellerPhone);
  await page.getByLabel(fa.auth.password, { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: fa.auth.submitRegister }).click();
  await expect(page).toHaveURL(/\/seller$/); // sellers land in their own panel

  await page.goto('/seller/store');
  const t = dash.seller.store;
  await page.getByLabel(t.username).fill(username);
  await page.getByLabel(t.shopName, { exact: true }).fill('فروشگاه آزمون');
  await page.getByLabel(t.address, { exact: true }).fill('ساوه، خیابان امام، پلاک ۱');
  await page.getByLabel(t.phone, { exact: true }).fill('08633333333');
  await page.getByRole('button', { name: dash.seller.createStore }).click();
  await toast(page, dash.common.saved);

  await page.goto('/seller');
  await expect(page.getByText(dash.seller.hidden)).toBeVisible();
  await expect(page.getByText(dash.seller.reasons.SELLER_NOT_APPROVED)).toBeVisible();
  expect((await request.get(`/shops/${username}`)).status()).toBe(404); // not publicly reachable
  await context.close();

  sellerToken = await apiLogin(request, sellerPhone, PASSWORD);
  const list = await (await request.get(`/api/v1/admin/sellers?q=${sellerPhone}`, { headers: bearer(adminToken) })).json();
  sellerId = list.data[0].id;
});

test('an admin approves the seller from the dashboard and the store goes public', async ({ request }) => {
  await uiLogin(admin, ADMIN.phone, ADMIN.password);
  await expect(admin).toHaveURL(/\/admin$/);
  await admin.goto('/admin/sellers?status=PENDING');
  await admin.getByPlaceholder(dash.common.search).fill(sellerPhone);
  const row = admin.getByRole('row').filter({ hasText: sellerPhone });
  await row.getByRole('button', { name: dash.admin.sellers.approve }).click();
  const dialog = admin.getByRole('alertdialog');
  await expect(dialog.getByText(dash.admin.sellers.confirm.approve)).toBeVisible();
  await dialog.getByRole('button', { name: dash.admin.sellers.approve, exact: true }).click();
  await toast(admin, dash.admin.sellers.done);
  await expect.poll(async () => (await request.get(`/shops/${username}`)).status()).toBe(200);
});

test('the seller adds a product with a variant and an image', async ({ browser, request }) => {
  const { context, page } = await newPage(browser);
  await uiLogin(page, sellerPhone, PASSWORD);
  await page.goto('/seller/products/new');
  const t = dash.seller.products;
  await page.getByLabel(t.name, { exact: true }).fill(productName);
  await page.getByLabel(t.category, { exact: true }).click();
  await page.getByRole('option').first().click();
  await page.getByRole('button', { name: dash.common.create, exact: true }).click();
  await page.waitForURL(/\/seller\/products\/(?!new)[a-z0-9]+$/);

  await page.getByLabel(t.color, { exact: true }).fill('مشکی');
  await page.getByLabel(t.size, { exact: true }).fill('M');
  await page.getByLabel(t.quantity, { exact: true }).fill('5');
  await page.getByRole('button', { name: t.addVariant }).click();
  await expect(page.getByText('مشکی').first()).toBeVisible();

  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: makePng() });
  await toast(page, dash.common.uploaded);
  await context.close();

  const mine = await (await request.get('/api/v1/seller/products', { headers: bearer(sellerToken) })).json();
  expect(mine.data[0].images).toHaveLength(1);
  expect(mine.data[0].variants[0].quantity).toBe(5);
});

test('the trial plan stops the 9th active product, on the server and in the dashboard', async ({ browser, request }) => {
  for (let i = 2; i <= 8; i++) {
    const r = await request.post('/api/v1/seller/products', { headers: bearer(sellerToken), data: { name: `Limit item ${i} ${unique.run}`, categoryId } });
    expect(r.status()).toBe(201);
  }
  const ninth = await request.post('/api/v1/seller/products', { headers: bearer(sellerToken), data: { name: 'Item nine', categoryId } });
  expect(ninth.status()).toBe(409);
  expect((await ninth.json()).code).toBe('PRODUCT_LIMIT_REACHED');

  const { context, page } = await newPage(browser);
  await uiLogin(page, sellerPhone, PASSWORD);
  await page.goto('/seller/products');
  await expect(page.getByText(dash.seller.products.limitReached)).toBeVisible();
  await context.close();
});

test('a customer finds the product by search, saves it and the store, and reports the store', async ({ browser }) => {
  const { context, page } = await newPage(browser);
  await uiLogin(page, customerPhone, PASSWORD);

  await page.goto('/search');
  await page.getByPlaceholder(fa.search.placeholder).fill(productName); // debounced: the URL follows the input
  await expect(page).toHaveURL(/q=Linen/);
  const card = page.getByRole('link', { name: new RegExp(productName) });
  await expect(card).toBeVisible();
  await page.getByRole('button', { name: fa.saved.save }).first().click();
  await toast(page, fa.saved.savedToast);

  const view = page.waitForRequest((r) => r.url().includes('/analytics/events') && r.method() === 'POST'); // the visit is counted
  await page.goto(`/shops/${username}`);
  await view;
  await page.getByRole('button', { name: fa.saved.save }).first().click();
  await toast(page, fa.saved.savedToast);

  await page.getByRole('button', { name: dash.report.button }).click();
  await page.getByRole('dialog').getByRole('button', { name: dash.report.submit }).click();
  await toast(page, dash.report.thanks);

  await page.goto('/saved');
  await expect(page.getByRole('link', { name: new RegExp(productName) })).toBeVisible();
  await page.getByRole('tab', { name: fa.saved.shops }).click();
  await expect(page.getByRole('link', { name: /فروشگاه آزمون/ })).toBeVisible();
  await context.close();
});

test('when the subscription ends the store disappears everywhere at once, and returns when time is added', async ({ request }) => {
  await admin.goto(`/admin/sellers/${sellerId}`);
  const d = dash.admin.sellers.detail;

  const expiry = admin.locator('form').filter({ has: admin.getByLabel(d.expiry) });
  await expiry.getByLabel(d.expiry).fill('2020-01-01T10:00');
  await expiry.getByLabel(dash.common.noteRequired).fill('پایان اشتراک (آزمون)');
  await expiry.getByRole('button', { name: d.apply }).click();
  await toast(admin, dash.common.saved);

  expect((await request.get(`/shops/${username}`)).status()).toBe(404);
  expect((await request.get(`/api/v1/shops/${username}`)).status()).toBe(404);
  expect((await (await request.get(`/api/v1/search?q=${encodeURIComponent(productName)}`)).json()).total).toBe(0);

  const adjust = admin.locator('form').filter({ has: admin.getByLabel(d.days) });
  await adjust.getByLabel(d.days).fill('30');
  await adjust.getByLabel(dash.common.noteRequired).fill('تمدید (آزمون)');
  await adjust.getByRole('button', { name: d.apply }).click();
  await expect.poll(async () => (await request.get(`/shops/${username}`)).status()).toBe(200);
  expect((await (await request.get(`/api/v1/search?q=${encodeURIComponent(productName)}`)).json()).total).toBe(1);
});

test('the seller sees the visit and the history shows every subscription change', async ({ request }) => {
  const report = await (await request.get('/api/v1/seller/analytics?days=7', { headers: bearer(sellerToken) })).json();
  expect(report.totals.storeViews).toBeGreaterThanOrEqual(1);
  expect(report.saved.shops).toBe(1);

  const history = await (await request.get(`/api/v1/admin/sellers/${sellerId}/subscription/history`, { headers: bearer(adminToken) })).json();
  const actions = history.data.map((h: { action: string }) => h.action);
  expect(actions).toEqual(expect.arrayContaining(['TRIAL_STARTED', 'EXPIRY_SET', 'TIME_ADDED']));
});
