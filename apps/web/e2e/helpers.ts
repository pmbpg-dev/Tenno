import { deflateSync } from 'zlib';
import type { APIRequestContext, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { fa } from '../src/constants/fa';

export const PASSWORD = 'E2eCorrectHorse-Battery9';
export const ADMIN = { phone: process.env.E2E_ADMIN_PHONE ?? '09120000000', password: process.env.E2E_ADMIN_PASSWORD ?? '' };

/** Unique per run so repeated runs against the same database never collide. */
const run = Date.now().toString().slice(-6);
export const unique = {
  run,
  phone: (n: number) => `0917${run}${n}`,
  username: (prefix: string) => `${prefix}_${run}`,
};

export async function apiLogin(request: APIRequestContext, identifier: string, password: string): Promise<string> {
  const res = await request.post('/api/v1/auth/login', { data: { identifier, password } });
  expect(res.ok(), `API login failed for ${identifier}: ${res.status()}`).toBeTruthy();
  return (await res.json()).accessToken as string;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Signs in through the real login form. */
export async function uiLogin(page: Page, identifier: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel(fa.auth.identifier).fill(identifier);
  await page.getByLabel(fa.auth.password, { exact: true }).fill(password);
  await page.getByRole('button', { name: fa.auth.submitLogin }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

/** A valid PNG built with Node only (no image library): solid colour, big enough to pass the API's minimum size. */
export function makePng(size = 320): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(Buffer.concat([t, data])));
    return Buffer.concat([len, t, data, sum]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, 0x80)]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
