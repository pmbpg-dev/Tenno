import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlanType, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { SubscriptionSyncService } from '../src/modules/subscriptions/subscription-sync.service';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const PASSWORD = 'CorrectHorse-Battery9';
const DAY = 86_400_000;

describe('TENNO business rules (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let sync: SubscriptionSyncService;
  let http: ReturnType<typeof request>;

  let adminToken: string;
  let customerToken: string;
  let sellerA: { id: string; token: string };
  let sellerB: { id: string; token: string };

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  const register = async (role: 'CUSTOMER' | 'SELLER', phone: string) => {
    const res = await http.post(`${API}/auth/register`).send({ name: 'Test User', phone, password: PASSWORD, role }).expect(201);
    return { id: res.body.user.id as string, token: res.body.accessToken as string };
  };

  const shopBody = (username: string) => ({
    username, shopName: `Shop ${username}`, address: 'Saveh, Imam Khomeini St', phone: '09121112233',
  });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    sync = app.get(SubscriptionSyncService);
    http = request(app.getHttpServer());

    // Clean slate (child tables first).
    for (const t of ['SubscriptionHistory', 'AdminNote', 'AnalyticsEvent', 'Favorite', 'SavedShop', 'Report', 'ProductImage',
      'Variant', 'Product', 'Shop', 'Subscription', 'RefreshToken', 'User']) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
    }
    const plans = [
      { type: PlanType.TRIAL, durationDays: 90, maxActiveProducts: 8 },
      { type: PlanType.ONE_MONTH, durationDays: 30, maxActiveProducts: 25 },
      { type: PlanType.SIX_MONTHS, durationDays: 180, maxActiveProducts: 25 },
      { type: PlanType.TWELVE_MONTHS, durationDays: 365, maxActiveProducts: 25 },
    ];
    for (const p of plans) await prisma.plan.upsert({ where: { type: p.type }, update: p, create: p });

    await prisma.user.create({
      data: { name: 'Admin', phone: '09120000001', passwordHash: await argon2.hash(PASSWORD), role: Role.ADMIN },
    });
    const login = await http.post(`${API}/auth/login`).send({ identifier: '09120000001', password: PASSWORD }).expect(200);
    adminToken = login.body.accessToken;

    customerToken = (await register('CUSTOMER', '09121000001')).token;
    sellerA = await register('SELLER', '09122000001');
    sellerB = await register('SELLER', '09122000002');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('seller visibility lifecycle', () => {
    it('creates a store but it is hidden while the seller is PENDING', async () => {
      await http.post(`${API}/seller/shop`).set(auth(sellerA.token)).send(shopBody('alpha_store')).expect(201);
      await http.get(`${API}/shops/alpha_store`).expect(404);
      const mine = await http.get(`${API}/seller/shop`).set(auth(sellerA.token)).expect(200);
      expect(mine.body.visibility.isPubliclyVisible).toBe(false);
      expect(mine.body.visibility.hiddenReasons).toContain('SELLER_NOT_APPROVED');
    });

    it('trial clock has not started before approval', async () => {
      const sub = await http.get(`${API}/subscriptions/mine`).set(auth(sellerA.token)).expect(200);
      expect(sub.body.endDate).toBeNull();
      expect(sub.body.productLimit).toBe(8);
    });

    it('admin approval starts the 90-day trial and makes the store visible', async () => {
      await http.post(`${API}/admin/sellers/${sellerA.id}/approve`).set(auth(adminToken)).send({}).expect(200);
      const res = await http.get(`${API}/shops/alpha_store`).expect(200);
      expect(res.body.isVerified).toBe(true);
      expect(res.body.ownerId).toBeUndefined(); // no internal fields leak

      const sub = await http.get(`${API}/subscriptions/mine`).set(auth(sellerA.token)).expect(200);
      expect(sub.body.status).toBe('TRIAL');
      expect(sub.body.remainingDays).toBeGreaterThanOrEqual(89);
      expect(sub.body.remainingDays).toBeLessThanOrEqual(90);

      const list = await http.get(`${API}/shops`).expect(200);
      expect(list.body.data.map((s: { slug: string }) => s.slug)).toContain('alpha_store');
      expect(list.body).toMatchObject({ page: 1, limit: 20 });
    });

    it('expired trial is hidden IMMEDIATELY, even though the sync job has not run', async () => {
      await prisma.subscription.update({ where: { userId: sellerA.id }, data: { endDate: new Date(Date.now() - 1000) } });
      await http.get(`${API}/shops/alpha_store`).expect(404);
      const list = await http.get(`${API}/shops`).expect(200);
      expect(list.body.data.map((s: { slug: string }) => s.slug)).not.toContain('alpha_store');
      // stored status is still TRIAL, API already reports the truth:
      const sub = await http.get(`${API}/subscriptions/mine`).set(auth(sellerA.token)).expect(200);
      expect(sub.body.status).toBe('EXPIRED');
    });

    it('the sync job later marks it EXPIRED and writes an AUTO_EXPIRED audit record', async () => {
      expect(await sync.syncExpired()).toBe(1);
      const stored = await prisma.subscription.findUniqueOrThrow({ where: { userId: sellerA.id } });
      expect(stored.status).toBe('EXPIRED');
      const h = await prisma.subscriptionHistory.findMany({ where: { sellerId: sellerA.id, action: 'AUTO_EXPIRED' } });
      expect(h).toHaveLength(1);
      expect(await sync.syncExpired()).toBe(0); // idempotent
    });

    it('admin adds time => visible again, with an audit record', async () => {
      await http.post(`${API}/admin/sellers/${sellerA.id}/subscription/adjust-time`)
        .set(auth(adminToken)).send({ days: 30, note: 'goodwill extension' }).expect(200);
      await http.get(`${API}/shops/alpha_store`).expect(200);
      const hist = await http.get(`${API}/admin/sellers/${sellerA.id}/subscription/history`).set(auth(adminToken)).expect(200);
      const actions = hist.body.data.map((h: { action: string }) => h.action);
      expect(actions).toEqual(expect.arrayContaining(['TRIAL_STARTED', 'AUTO_EXPIRED', 'TIME_ADDED']));
      const added = hist.body.data.find((h: { action: string }) => h.action === 'TIME_ADDED');
      expect(added.adminId).not.toBeNull();
      expect(added.daysAdded).toBeGreaterThanOrEqual(29);
    });

    it('activating a paid plan stacks on the remaining valid time', async () => {
      const before = await http.get(`${API}/subscriptions/mine`).set(auth(sellerA.token)).expect(200);
      await http.post(`${API}/admin/sellers/${sellerA.id}/subscription/activate-plan`)
        .set(auth(adminToken)).send({ planType: 'ONE_MONTH' }).expect(200);
      const after = await http.get(`${API}/subscriptions/mine`).set(auth(sellerA.token)).expect(200);
      expect(after.body.status).toBe('ACTIVE');
      expect(after.body.productLimit).toBe(25);
      const gained = (Date.parse(after.body.endDate) - Date.parse(before.body.endDate)) / DAY;
      expect(Math.round(gained)).toBe(30);
    });

    it('suspended seller is hidden even with a valid active subscription; reactivation restores', async () => {
      await http.post(`${API}/admin/sellers/${sellerA.id}/suspend`).set(auth(adminToken)).send({ note: 'policy' }).expect(200);
      await http.get(`${API}/shops/alpha_store`).expect(404);
      await http.post(`${API}/admin/sellers/${sellerA.id}/reactivate`).set(auth(adminToken)).send({}).expect(200);
      await http.get(`${API}/shops/alpha_store`).expect(200);
    });

    it('invalid state transitions are rejected with 409', async () => {
      await http.post(`${API}/admin/sellers/${sellerA.id}/reject`).set(auth(adminToken)).send({ note: 'too late' }).expect(409);
      await http.post(`${API}/admin/sellers/${sellerA.id}/reactivate`).set(auth(adminToken)).send({}).expect(409);
    });

    it('rejected seller stays hidden', async () => {
      await http.post(`${API}/seller/shop`).set(auth(sellerB.token)).send(shopBody('beta_store')).expect(201);
      await http.post(`${API}/admin/sellers/${sellerB.id}/reject`).set(auth(adminToken)).send({ note: 'fake docs' }).expect(200);
      await http.get(`${API}/shops/beta_store`).expect(404);
    });

    it('FEATURED/PREMIUM never overrides visibility', async () => {
      const shop = await prisma.shop.findUniqueOrThrow({ where: { ownerId: sellerB.id } });
      await http.patch(`${API}/admin/shops/${shop.id}/store-type`).set(auth(adminToken)).send({ storeType: 'PREMIUM', featuredOrder: 1 }).expect(200);
      await http.get(`${API}/shops/beta_store`).expect(404);
      const list = await http.get(`${API}/shops`).expect(200);
      expect(list.body.data.map((s: { slug: string }) => s.slug)).not.toContain('beta_store');
    });
  });

  describe('authorization', () => {
    it('unauthenticated => 401', async () => {
      await http.get(`${API}/admin/sellers`).expect(401);
      await http.get(`${API}/seller/shop`).expect(401);
    });
    it('customer on admin endpoint => 403', async () => {
      await http.get(`${API}/admin/sellers`).set(auth(customerToken)).expect(403);
      await http.post(`${API}/admin/sellers/${sellerA.id}/approve`).set(auth(customerToken)).send({}).expect(403);
    });
    it('customer on seller endpoint => 403', async () => {
      await http.get(`${API}/seller/shop`).set(auth(customerToken)).expect(403);
      await http.get(`${API}/subscriptions/mine`).set(auth(customerToken)).expect(403);
    });
    it('seller on admin endpoint => 403 (a seller cannot approve themselves)', async () => {
      await http.post(`${API}/admin/sellers/${sellerA.id}/approve`).set(auth(sellerA.token)).send({}).expect(403);
      await http.post(`${API}/admin/sellers/${sellerA.id}/subscription/adjust-time`).set(auth(sellerA.token)).send({ days: 999, note: 'self' }).expect(403);
    });
  });

  describe('seller cannot escalate or touch other sellers', () => {
    it('seller trying to make themselves FEATURED/PREMIUM or change status => 400', async () => {
      for (const body of [{ storeType: 'FEATURED' }, { storeType: 'PREMIUM' }, { isFeatured: true }, { status: 'ACTIVE' }, { ownerId: sellerB.id }]) {
        const res = await http.patch(`${API}/seller/shop`).set(auth(sellerA.token)).send(body).expect(400);
        expect(res.body).toMatchObject({ success: false, code: 'VALIDATION_FAILED' });
      }
      const shop = await prisma.shop.findUniqueOrThrow({ where: { ownerId: sellerA.id } });
      expect(shop.storeType).toBe('NORMAL');
    });

    it('seller cannot set storeType while creating a store either', async () => {
      await http.post(`${API}/seller/shop`).set(auth(sellerB.token)).send({ ...shopBody('beta_two'), storeType: 'PREMIUM' }).expect(400);
    });

    it("seller B's edits can only ever affect seller B's own store", async () => {
      await http.patch(`${API}/seller/shop`).set(auth(sellerB.token)).send({ shopName: 'Renamed By B' }).expect(200);
      const a = await prisma.shop.findUniqueOrThrow({ where: { ownerId: sellerA.id } });
      const b = await prisma.shop.findUniqueOrThrow({ where: { ownerId: sellerB.id } });
      expect(a.shopName).toBe('Shop alpha_store');
      expect(b.shopName).toBe('Renamed By B');
    });

    it('username is permanent and unique', async () => {
      await http.patch(`${API}/seller/shop`).set(auth(sellerA.token)).send({ username: 'new_name' }).expect(400);
      const dup = await register('SELLER', '09122000003');
      await http.post(`${API}/seller/shop`).set(auth(dup.token)).send(shopBody('alpha_store')).expect(409);
    });
  });

  describe('input and pagination safety', () => {
    it('rejects unlimited / invalid pagination', async () => {
      await http.get(`${API}/shops?limit=1000`).expect(400);
      await http.get(`${API}/shops?page=0`).expect(400);
      await http.get(`${API}/admin/sellers?limit=51`).set(auth(adminToken)).expect(400);
    });

    it('rejects removing time without a note, zero days, or absurd values', async () => {
      const url = `${API}/admin/sellers/${sellerA.id}/subscription/adjust-time`;
      await http.post(url).set(auth(adminToken)).send({ days: 5 }).expect(400);
      await http.post(url).set(auth(adminToken)).send({ days: 0, note: 'noop' }).expect(400);
      await http.post(url).set(auth(adminToken)).send({ days: 99999, note: 'huge' }).expect(400);
    });

    it('admin seller list is paginated and filterable', async () => {
      const res = await http.get(`${API}/admin/sellers?status=APPROVED&limit=5`).set(auth(adminToken)).expect(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.every((s: { sellerStatus: string }) => s.sellerStatus === 'APPROVED')).toBe(true);
    });
  });

  describe('refresh tokens', () => {
    it('refresh requires the CSRF header and rotates; reusing an old token kills the session', async () => {
      const login = await http.post(`${API}/auth/login`).send({ identifier: '09121000001', password: PASSWORD }).expect(200);
      const cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

      await http.post(`${API}/auth/refresh`).set('Cookie', cookie).expect(403); // missing header
      const ok = await http.post(`${API}/auth/refresh`).set('Cookie', cookie).set('x-tenno-csrf', '1').expect(200);
      expect(ok.body.accessToken).toBeDefined();
      const newCookie = (ok.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

      // replaying the OLD token is theft behaviour: rejected, and the new token dies too
      await http.post(`${API}/auth/refresh`).set('Cookie', cookie).set('x-tenno-csrf', '1').expect(401);
      await http.post(`${API}/auth/refresh`).set('Cookie', newCookie).set('x-tenno-csrf', '1').expect(401);
    });
  });
});
