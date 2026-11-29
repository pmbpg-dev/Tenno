import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

/**
 * Browser tests. They need the whole stack running (database + seeded admin + API + web). Locally:
 *   docker compose up -d && npm run db:init && npm run seed     (from the repo root)
 *   npm run api:dev   and   npm run web:dev                      (two terminals)
 *   E2E_ADMIN_PASSWORD=<seed admin password> npm run e2e
 * The journey spec runs once (desktop); the layout/accessibility specs run on desktop AND a phone.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'fa-IR', timezoneId: 'Asia/Tehran' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 5'] }, testIgnore: /journey\.spec\.ts/ },
  ],
});
