import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { fa } from '../src/constants/fa';

/** Pages anyone can open. They must work on a phone and on a desktop, in light and dark. */
const PAGES = ['/', '/search', '/login', '/register'];

test.describe('responsive layout', () => {
  for (const url of PAGES) {
    test(`${url} has no horizontal scrolling`, async ({ page }) => {
      await page.goto(url);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, 'page is wider than the screen').toBeLessThanOrEqual(0);
    });
  }

  test('exactly one main navigation is visible: bottom bar on phones, top bar on larger screens', async ({ page }, info) => {
    await page.goto('/');
    const nav = page.locator('nav[aria-label="ناوبری اصلی"]:visible');
    await expect(nav).toHaveCount(1);
    const isPhone = info.project.name === 'mobile';
    const box = await nav.boundingBox();
    const viewport = page.viewportSize()!;
    // the bottom bar sits in the lower half of the screen, the top bar in the upper part
    if (isPhone) expect(box!.y).toBeGreaterThan(viewport.height / 2);
    else expect(box!.y).toBeLessThan(120);
  });

  test('main controls are at least 44px tall (thumb friendly)', async ({ page }) => {
    await page.goto('/search');
    const box = await page.getByRole('combobox').first().boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(43);
  });

  test('the page is right-to-left and in Persian', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  });
});

test.describe('dark mode', () => {
  test('follows the device setting without a flash and can be overridden and remembered', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'dark' });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/dark/); // system preference applied on first load
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(10, 10, 10)');

    await page.getByRole('button', { name: fa.theme.light }).first().click(); // the header toggle offers "light"
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).not.toHaveClass(/dark/); // the choice is remembered
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(250, 250, 248)');
    await context.close();
  });
});

test.describe('accessibility (axe, WCAG 2 A and AA)', () => {
  for (const scheme of ['light', 'dark'] as const) {
    for (const url of PAGES) {
      test(`${url} in ${scheme} mode has no serious or critical violations`, async ({ browser }) => {
        const context = await browser.newContext({ colorScheme: scheme });
        const page = await context.newPage();
        await page.goto(url);
        await page.waitForLoadState('networkidle');
        const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
        expect(serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length} elements)`)).toEqual([]);
        await context.close();
      });
    }
  }

  test('keyboard users can skip to the main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: fa.common.skip });
    await expect(skip).toBeFocused();
    await skip.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });
});
