// Runs only when a real Redis is available:  TEST_REDIS_URL=redis://localhost:6379 npm run test:e2e
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlanType, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import Redis from 'ioredis';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { RedisThrottlerStorage } from '../src/common/redis-throttler.storage';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';

const API = '/api/v1';
const PASSWORD = 'CorrectHorse-Battery9';
const REDIS_URL = process.env.TEST_REDIS_URL;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

(REDIS_URL ? describe : describe.skip)('Redis cache, invalidation and rate limiting (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let redis: Redis;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let phoneSeq = 0;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const shopSlugs = async () => ((await http.get(`${API}/shops`).expect(200)).body.data as { slug: string }[]).map((s) => s.slug);

  const newApprovedSeller = async (username: string) => {
    const phone = `0915${String(++phoneSeq).padStart(7, '0')}`;
    const reg = await http.post(`${API}/auth/register`).send({ name: 'Seller', phone, password: PASSWORD, role: 'SELLER' }).expect(201);
    const s = { id: reg.body.user.id as string, token: reg.body.accessToken as string };
    await http.post(`${API}/seller/shop`).set(auth(s.token)).send({ username, shopName: `Shop ${username}`, address: 'Saveh, Main Street', phone: '09121112233' }).expect(201);
    await http.post(`${API}/admin/sellers/${s.id}/approve`).set(auth(adminToken)).send({}).expect(200);
    return s;
  };

  beforeAll(async () => {
    process.env.REDIS_URL = REDIS_URL; // must be set before the app reads its configuration
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService).client as Redis;
    http = request(app.getHttpServer());

    const keys = await redis.keys('tenno:*');
    if (keys.length) await redis.del(...keys);
    for (const t of ['SubscriptionHistory', 'AdminNote', 'AnalyticsEvent', 'Favorite', 'SavedShop', 'Report', 'ProductImage',
      'Variant', 'Product', 'Shop', 'Subscription', 'RefreshToken', 'User', 'FeaturedCollection', 'Category']) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
    }
    for (const p of [
      { type: PlanType.TRIAL, durationDays: 90, maxActiveProducts: 8 },
      { type: PlanType.ONE_MONTH, durationDays: 30, maxActiveProducts: 25 },
    ]) await prisma.plan.upsert({ where: { type: p.type }, update: p, create: p });
    await prisma.user.create({ data: { name: 'Admin', phone: '09120000007', passwordHash: await argon2.hash(PASSWORD), role: Role.ADMIN } });
    adminToken = (await http.post(`${API}/auth/login`).send({ identifier: '09120000007', password: PASSWORD }).expect(200)).body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('caches categories and invalidates them the moment an admin changes one', async () => {
    expect((await http.get(`${API}/categories`).expect(200)).body).toHaveLength(0);
    expect((await redis.keys('tenno:cache:categories:*:public')).length).toBe(1);
    await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'Men' }).expect(201);
    expect((await http.get(`${API}/categories`).expect(200)).body).toHaveLength(1); // not the stale empty list
  });

  it('a newly approved store appears in the cached store list immediately', async () => {
    expect(await shopSlugs()).toEqual([]);
    await newApprovedSeller('first_shop');
    expect(await shopSlugs()).toEqual(['first_shop']);
    await newApprovedSeller('second_shop');
    expect((await shopSlugs()).sort()).toEqual(['first_shop', 'second_shop']);
  });

  it('suspension removes a store from the cached list immediately', async () => {
    const shop = await prisma.shop.findUniqueOrThrow({ where: { slug: 'second_shop' } });
    await shopSlugs(); // warm the cache
    await http.post(`${API}/admin/sellers/${shop.ownerId}/suspend`).set(auth(adminToken)).send({ note: 'test' }).expect(200);
    expect(await shopSlugs()).toEqual(['first_shop']);
  });

  it('a cache entry can never outlive the subscription of a store it shows', async () => {
    const shop = await prisma.shop.findUniqueOrThrow({ where: { slug: 'first_shop' } });
    // Expires in 4 seconds, set through the API so the cache is invalidated and then re-filled.
    await http.post(`${API}/admin/sellers/${shop.ownerId}/subscription/set-expiry`).set(auth(adminToken))
      .send({ endDate: new Date(Date.now() + 4000).toISOString(), note: 'short' }).expect(200);
    expect(await shopSlugs()).toEqual(['first_shop']);

    const version = await redis.get('tenno:cache:shops:version'); // old versions linger until their TTL, so use the current one
    const ttl = await redis.ttl(`tenno:cache:shops:${version}:list:1:20`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(4); // would be 60 without clipping
    await sleep(4500);
    expect(await shopSlugs()).toEqual([]); // gone, with no invalidation event and no cron
  });

  it('rate-limit counters are shared through Redis and block after the limit', async () => {
    const storage = new RedisThrottlerStorage(redis);
    const hit = () => storage.increment('203.0.113.9', 1000, 3, 0, 'e2e');
    const results = [await hit(), await hit(), await hit(), await hit()];
    expect(results.map((r) => r.isBlocked)).toEqual([false, false, false, true]);
    await sleep(1200);
    expect((await hit()).isBlocked).toBe(false); // new window
  });
});
