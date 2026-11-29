import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlanType, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const PASSWORD = 'CorrectHorse-Battery9';
type Acct = { id: string; token: string };

describe('Analytics, reports, content and admin tools (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let adminId: string;
  let customer: Acct;
  let A: Acct; let B: Acct;
  let categoryId: string;
  let productA: { id: string; slug: string };
  let shopAId: string;
  let phoneSeq = 0;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const png = () => sharp({ create: { width: 800, height: 500, channels: 3, background: '#777777' } }).png().toBuffer();

  const newAccount = async (role: 'CUSTOMER' | 'SELLER'): Promise<Acct> => {
    const phone = `0916${String(++phoneSeq).padStart(7, '0')}`;
    const reg = await http.post(`${API}/auth/register`).send({ name: 'User', phone, password: PASSWORD, role }).expect(201);
    return { id: reg.body.user.id, token: reg.body.accessToken };
  };
  const newSeller = async (username: string): Promise<Acct> => {
    const s = await newAccount('SELLER');
    await http.post(`${API}/seller/shop`).set(auth(s.token)).send({ username, shopName: `Shop ${username}`, address: 'Saveh, Main Street', phone: '09121112233' }).expect(201);
    await http.post(`${API}/admin/sellers/${s.id}/approve`).set(auth(adminToken)).send({}).expect(200);
    return s;
  };
  const track = (body: object) => http.post(`${API}/analytics/events`).send(body);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    http = request(app.getHttpServer());

    for (const t of ['SubscriptionHistory', 'AdminNote', 'AnalyticsEvent', 'Favorite', 'SavedShop', 'Report', 'ProductImage', 'Variant',
      'Product', 'Shop', 'Subscription', 'RefreshToken', 'User', 'FeaturedCollection', 'Banner', 'Category']) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
    }
    // the partial unique index normally comes from prisma/sql/constraints.sql
    await prisma.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "report_one_open_per_target" ON "Report" ("reporterId","targetType","targetId") WHERE "status" IN ('OPEN','IN_REVIEW')`);
    for (const p of [
      { type: PlanType.TRIAL, durationDays: 90, maxActiveProducts: 8 },
      { type: PlanType.ONE_MONTH, durationDays: 30, maxActiveProducts: 25 },
    ]) await prisma.plan.upsert({ where: { type: p.type }, update: p, create: p });

    const admin = await prisma.user.create({ data: { name: 'Admin', phone: '09120000006', passwordHash: await argon2.hash(PASSWORD), role: Role.ADMIN } });
    adminId = admin.id;
    adminToken = (await http.post(`${API}/auth/login`).send({ identifier: '09120000006', password: PASSWORD }).expect(200)).body.accessToken;
    categoryId = (await prisma.category.create({ data: { name: 'Men', slug: 'men' } })).id;

    customer = await newAccount('CUSTOMER');
    A = await newSeller('seller_a');
    B = await newSeller('seller_b');
    shopAId = (await prisma.shop.findUniqueOrThrow({ where: { ownerId: A.id } })).id;
    const p = (await http.post(`${API}/seller/products`).set(auth(A.token)).send({ name: 'Tracked Tee', categoryId }).expect(201)).body;
    productA = { id: p.id, slug: p.slug };
  });

  afterAll(async () => {
    await app.close();
  });

  // ───────────── analytics ─────────────
  describe('analytics tracking', () => {
    it('records anonymous events for visible stores and products and stores no user identity', async () => {
      await track({ type: 'STORE_VIEW', shopSlug: 'seller_a' }).expect(204);
      await track({ type: 'STORE_VIEW', shopSlug: 'seller_a' }).expect(204);
      await track({ type: 'PRODUCT_VIEW', shopSlug: 'seller_a', productId: productA.id }).expect(204);
      await track({ type: 'PHONE_CLICK', shopSlug: 'seller_a' }).expect(204);
      await track({ type: 'WHATSAPP_CLICK', shopSlug: 'seller_a' }).expect(204);
      await track({ type: 'MAP_CLICK', shopSlug: 'seller_a' }).expect(204);
      const rows = await prisma.analyticsEvent.findMany({ where: { shopId: shopAId } });
      expect(rows).toHaveLength(6);
      expect(Object.keys(rows[0])).not.toContain('userId'); // the table has no way to identify a visitor
    });

    it('silently ignores hidden/unknown targets (no way to probe for hidden stores)', async () => {
      await track({ type: 'STORE_VIEW', shopSlug: 'does_not_exist' }).expect(204);
      await track({ type: 'PRODUCT_VIEW', shopSlug: 'seller_b', productId: productA.id }).expect(204); // product belongs to A, not B
      expect(await prisma.analyticsEvent.count()).toBe(6);
    });

    it('rejects malformed events and event types a browser must not send', async () => {
      await track({ type: 'PRODUCT_VIEW', shopSlug: 'seller_a' }).expect(400); // product id required
      await track({ type: 'STORE_VIEW', shopSlug: 'seller_a', productId: productA.id }).expect(400);
      await track({ type: 'PROFILE_VISIT', shopSlug: 'seller_a' }).expect(400);
      await track({ type: 'STORE_VIEW', shopSlug: 'seller_a', userId: 'x' }).expect(400); // no identity fields accepted
      await track({ type: 'NOPE', shopSlug: 'seller_a' }).expect(400);
    });

    it('does not count events for a store whose subscription has ended', async () => {
      await prisma.subscription.update({ where: { userId: B.id }, data: { endDate: new Date(Date.now() - 1000) } });
      await track({ type: 'STORE_VIEW', shopSlug: 'seller_b' }).expect(204);
      const shopB = await prisma.shop.findUniqueOrThrow({ where: { ownerId: B.id } });
      expect(await prisma.analyticsEvent.count({ where: { shopId: shopB.id } })).toBe(0);
      await http.post(`${API}/admin/sellers/${B.id}/subscription/adjust-time`).set(auth(adminToken)).send({ days: 30, note: 'restore' }).expect(200);
    });
  });

  describe('clearing optional store fields', () => {
    it('lets a seller clear optional fields with null, but never the required ones', async () => {
      await http.patch(`${API}/seller/shop`).set(auth(A.token)).send({ instagramUrl: 'https://instagram.com/seller_a', latitude: 34.99, longitude: 50.35 }).expect(200);
      await http.patch(`${API}/seller/shop`).set(auth(A.token)).send({ instagramUrl: null }).expect(200);
      expect((await prisma.shop.findUniqueOrThrow({ where: { id: shopAId } })).instagramUrl).toBeNull();
      for (const field of ['shopName', 'address', 'phone']) {
        const r = await http.patch(`${API}/seller/shop`).set(auth(A.token)).send({ [field]: null }).expect(400);
        expect(r.body.code).toBe('REQUIRED_FIELD');
      }
      // clearing only one coordinate would leave a half-location: refused
      await http.patch(`${API}/seller/shop`).set(auth(A.token)).send({ latitude: null }).expect(400);
      await http.patch(`${API}/seller/shop`).set(auth(A.token)).send({ latitude: null, longitude: null }).expect(200);
    });
  });

  describe('seller dashboard and analytics', () => {
    it('shows the seller only their own totals, daily series and top products', async () => {
      const r = await http.get(`${API}/seller/analytics?days=7`).set(auth(A.token)).expect(200);
      expect(r.body.totals).toMatchObject({ storeViews: 2, productViews: 1, totalViews: 3, contactClicks: 2, phoneClicks: 1, whatsappClicks: 1, mapClicks: 1 });
      expect(r.body.daily).toHaveLength(7);
      expect(r.body.daily.reduce((n: number, d: { views: number }) => n + d.views, 0)).toBe(3);
      expect(r.body.topProducts).toEqual([{ name: 'Tracked Tee', slug: productA.slug, views: 1 }]);

      const b = await http.get(`${API}/seller/analytics`).set(auth(B.token)).expect(200);
      expect(b.body.totals.totalViews).toBe(0); // seller B sees none of A's traffic
    });

    it('counts saves, validates the range, and is seller-only', async () => {
      await http.post(`${API}/saved-shops/${shopAId}`).set(auth(customer.token)).expect(200);
      await http.post(`${API}/favorites/products/${productA.id}`).set(auth(customer.token)).expect(200);
      const r = await http.get(`${API}/seller/analytics`).set(auth(A.token)).expect(200);
      expect(r.body.saved).toEqual({ shops: 1, products: 1 });
      await http.get(`${API}/seller/analytics?days=365`).set(auth(A.token)).expect(400);
      await http.get(`${API}/seller/analytics`).set(auth(customer.token)).expect(403);
      await http.get(`${API}/seller/analytics`).set(auth(adminToken)).expect(403);
    });

    it('gives a one-request dashboard overview, including the visibility state', async () => {
      const r = await http.get(`${API}/seller/dashboard`).set(auth(A.token)).expect(200);
      expect(r.body.shop.visibility.isPubliclyVisible).toBe(true);
      expect(r.body.subscription).toMatchObject({ status: 'TRIAL', productLimit: 8 });
      expect(r.body.products).toEqual({ active: 1, limit: 8 });
      expect(r.body.stats.totalViews).toBe(3);
    });

    it('works for a brand-new seller without a store yet', async () => {
      const fresh = await newAccount('SELLER');
      const r = await http.get(`${API}/seller/dashboard`).set(auth(fresh.token)).expect(200);
      expect(r.body.shop).toBeNull();
      expect(r.body.stats).toBeNull();
      await http.get(`${API}/seller/analytics`).set(auth(fresh.token)).expect(404);
    });
  });

  // ───────────── reports ─────────────
  describe('reports', () => {
    let reportId: string;

    it('lets a customer report a visible store or product', async () => {
      await http.post(`${API}/reports`).set(auth(customer.token)).send({ targetType: 'SHOP', targetId: shopAId, reason: 'FAKE_INFORMATION' }).expect(201);
      await http.post(`${API}/reports`).set(auth(customer.token)).send({ targetType: 'PRODUCT', targetId: productA.id, reason: 'WRONG_CATEGORY' }).expect(201);
    });

    it('refuses duplicates, hidden targets, and incomplete "other" reports', async () => {
      const dup = await http.post(`${API}/reports`).set(auth(customer.token)).send({ targetType: 'SHOP', targetId: shopAId, reason: 'FAKE_INFORMATION' }).expect(409);
      expect(dup.body.code).toBe('ALREADY_REPORTED');
      const hidden = await newAccount('SELLER');
      await http.post(`${API}/seller/shop`).set(auth(hidden.token)).send({ username: 'pending_shop', shopName: 'Pending', address: 'Saveh, Somewhere', phone: '09121112233' }).expect(201);
      const pendingShop = await prisma.shop.findUniqueOrThrow({ where: { ownerId: hidden.id } });
      await http.post(`${API}/reports`).set(auth(customer.token)).send({ targetType: 'SHOP', targetId: pendingShop.id, reason: 'OTHER', details: 'something wrong' }).expect(404);
      await http.post(`${API}/reports`).set(auth(customer.token)).send({ targetType: 'SHOP', targetId: shopAId, reason: 'OTHER' }).expect(400);
    });

    it('parallel duplicate reports create exactly one', async () => {
      const other = await newAccount('CUSTOMER');
      const results = await Promise.all(Array.from({ length: 6 }, () =>
        http.post(`${API}/reports`).set(auth(other.token)).send({ targetType: 'SHOP', targetId: shopAId, reason: 'INAPPROPRIATE_CONTENT' })));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(await prisma.report.count({ where: { reporterId: other.id } })).toBe(1);
    });

    it('only customers can report; admin tools are admin-only', async () => {
      await http.post(`${API}/reports`).send({}).expect(401);
      await http.post(`${API}/reports`).set(auth(A.token)).send({ targetType: 'SHOP', targetId: shopAId, reason: 'FAKE_INFORMATION' }).expect(403);
      await http.get(`${API}/admin/reports`).set(auth(customer.token)).expect(403);
      await http.get(`${API}/admin/reports`).set(auth(A.token)).expect(403);
    });

    it('admin lists reports with resolved targets, paginated and filterable', async () => {
      const r = await http.get(`${API}/admin/reports?status=OPEN&limit=50`).set(auth(adminToken)).expect(200);
      expect(r.body.total).toBe(3);
      const shopReport = r.body.data.find((x: { targetType: string; reporter: { id: string } }) => x.targetType === 'SHOP' && x.reporter.id === customer.id);
      expect(shopReport.target).toMatchObject({ label: 'Shop seller_a', shopSlug: 'seller_a' });
      const productReport = r.body.data.find((x: { targetType: string }) => x.targetType === 'PRODUCT');
      expect(productReport.target.label).toContain('Tracked Tee');
      reportId = shopReport.id;
      await http.get(`${API}/admin/reports?limit=51`).set(auth(adminToken)).expect(400);
    });

    it('moves reports forward only; decided reports are final', async () => {
      await http.patch(`${API}/admin/reports/${reportId}`).set(auth(adminToken)).send({ status: 'IN_REVIEW' }).expect(200);
      const done = await http.patch(`${API}/admin/reports/${reportId}`).set(auth(adminToken)).send({ status: 'RESOLVED', resolution: 'Seller corrected the info' }).expect(200);
      expect(done.body.status).toBe('RESOLVED');
      expect((await prisma.report.findUniqueOrThrow({ where: { id: reportId } })).reviewedById).toBe(adminId);
      await http.patch(`${API}/admin/reports/${reportId}`).set(auth(adminToken)).send({ status: 'DISMISSED' }).expect(409);
      await http.patch(`${API}/admin/reports/${reportId}`).set(auth(adminToken)).send({ status: 'OPEN' }).expect(400);
      await http.patch(`${API}/admin/reports/nope`).set(auth(adminToken)).send({ status: 'RESOLVED' }).expect(404);
    });

    it('after a report is decided the same person may report again', async () => {
      await http.post(`${API}/reports`).set(auth(customer.token)).send({ targetType: 'SHOP', targetId: shopAId, reason: 'FAKE_INFORMATION' }).expect(201);
    });
  });

  // ───────────── content: banners and collections ─────────────
  describe('banners and collections', () => {
    let imageUrl: string;
    let bannerId: string;
    let collectionId: string;

    it('admin uploads an image; wrong types and non-admins are refused', async () => {
      const ok = await http.post(`${API}/admin/uploads/banner`).set(auth(adminToken)).attach('file', await png(), { filename: 'b.png', contentType: 'image/png' }).expect(201);
      expect(ok.body.imageUrl).toMatch(/content\/banner\/.+\.webp$/);
      imageUrl = ok.body.imageUrl;
      await http.post(`${API}/admin/uploads/banner`).set(auth(A.token)).attach('file', await png(), { filename: 'b.png', contentType: 'image/png' }).expect(403);
      await http.post(`${API}/admin/uploads/video`).set(auth(adminToken)).attach('file', await png(), { filename: 'b.png', contentType: 'image/png' }).expect(400);
      await http.post(`${API}/admin/uploads/banner`).set(auth(adminToken)).attach('file', Buffer.from('not an image'), { filename: 'b.png', contentType: 'image/png' }).expect(400);
    });

    it('creates banners only with our own images and safe links', async () => {
      const base = { type: 'HERO', title: 'Autumn', description: 'New season', ctaLabel: 'See more', imageUrl };
      await http.post(`${API}/admin/banners`).set(auth(adminToken)).send({ ...base, imageUrl: 'https://evil.example/x.png' }).expect(400);
      await http.post(`${API}/admin/banners`).set(auth(adminToken)).send({ ...base, linkUrl: 'javascript:alert(1)' }).expect(400);
      await http.post(`${API}/admin/banners`).set(auth(adminToken)).send({ ...base, linkUrl: '//evil.com' }).expect(400);
      await http.post(`${API}/admin/banners`).set(auth(customer.token)).send(base).expect(403);
      const created = await http.post(`${API}/admin/banners`).set(auth(adminToken)).send({ ...base, linkUrl: '/search?categorySlug=men' }).expect(201);
      bannerId = created.body.id;
      expect(created.body.isActive).toBe(true);
    });

    it('public sees only active banners; disabling hides immediately', async () => {
      expect((await http.get(`${API}/banners?type=HERO`).expect(200)).body.map((b: { title: string }) => b.title)).toEqual(['Autumn']);
      expect((await http.get(`${API}/banners?type=PROMOTIONAL`).expect(200)).body).toEqual([]);
      await http.patch(`${API}/admin/banners/${bannerId}`).set(auth(adminToken)).send({ isActive: false }).expect(200);
      expect((await http.get(`${API}/banners`).expect(200)).body).toEqual([]);
      expect((await http.get(`${API}/admin/banners`).set(auth(adminToken)).expect(200)).body).toHaveLength(1);
      await http.patch(`${API}/admin/banners/${bannerId}`).set(auth(adminToken)).send({ isActive: true }).expect(200);
    });

    it('reorders banners (every id exactly once) and deletes with image cleanup', async () => {
      const second = await http.post(`${API}/admin/banners`).set(auth(adminToken)).send({ type: 'PROMOTIONAL', title: 'Second', imageUrl }).expect(201);
      await http.put(`${API}/admin/banners/order`).set(auth(adminToken)).send({ ids: [second.body.id, bannerId] }).expect(200);
      expect((await http.get(`${API}/banners`).expect(200)).body.map((b: { title: string }) => b.title)).toEqual(['Second', 'Autumn']);
      await http.put(`${API}/admin/banners/order`).set(auth(adminToken)).send({ ids: [bannerId] }).expect(400);
      await http.delete(`${API}/admin/banners/${second.body.id}`).set(auth(adminToken)).expect(204);
      await http.delete(`${API}/admin/banners/${second.body.id}`).set(auth(adminToken)).expect(404);
      // both banners used the same image: it must still be served because the first banner needs it
      await request(app.getHttpServer()).get(new URL(imageUrl).pathname).expect(200);
    });

    it('manages featured collections that lead to a category', async () => {
      const created = await http.post(`${API}/admin/collections`).set(auth(adminToken)).send({ title: 'Men', slug: 'men', categoryId }).expect(201);
      collectionId = created.body.id;
      await http.post(`${API}/admin/collections`).set(auth(adminToken)).send({ title: 'Men Again', slug: 'men' }).expect(409);
      await http.post(`${API}/admin/collections`).set(auth(adminToken)).send({ title: 'پیراهن' }).expect(400); // Persian title needs a slug
      await http.post(`${API}/admin/collections`).set(auth(adminToken)).send({ title: 'Bad', slug: 'bad', categoryId: 'nope' }).expect(400);
      const pub = await http.get(`${API}/collections`).expect(200);
      expect(pub.body).toEqual([{ slug: 'men', title: 'Men', description: null, imageUrl: null, category: { slug: 'men', name: 'Men' } }]);
      await http.patch(`${API}/admin/collections/${collectionId}`).set(auth(adminToken)).send({ isActive: false }).expect(200);
      expect((await http.get(`${API}/collections`).expect(200)).body).toEqual([]);
      await http.delete(`${API}/admin/collections/${collectionId}`).set(auth(adminToken)).expect(204);
    });
  });

  // ───────────── admin directory & statistics ─────────────
  describe('admin users, subscriptions and overview', () => {
    it('lists users with filters and keeps the list admin-only', async () => {
      const sellers = await http.get(`${API}/admin/users?role=SELLER&limit=50`).set(auth(adminToken)).expect(200);
      expect(sellers.body.data.every((u: { role: string }) => u.role === 'SELLER')).toBe(true);
      expect(JSON.stringify(sellers.body)).not.toMatch(/passwordHash/);
      await http.get(`${API}/admin/users`).set(auth(customer.token)).expect(403);
      await http.get(`${API}/admin/users?limit=51`).set(auth(adminToken)).expect(400);
    });

    it('suspending a user kills their session at once and hides their store; reactivating restores', async () => {
      const victim = await newSeller('victim_shop');
      await http.get(`${API}/shops/victim_shop`).expect(200);
      await http.patch(`${API}/admin/users/${victim.id}/status`).set(auth(adminToken)).send({ status: 'SUSPENDED' }).expect(200);
      await http.get(`${API}/auth/me`).set(auth(victim.token)).expect(403); // existing access token stops working
      await http.get(`${API}/shops/victim_shop`).expect(404);
      expect(await prisma.refreshToken.count({ where: { userId: victim.id, revokedAt: null } })).toBe(0);
      await http.patch(`${API}/admin/users/${victim.id}/status`).set(auth(adminToken)).send({ status: 'ACTIVE' }).expect(200);
      await http.get(`${API}/shops/victim_shop`).expect(200);
    });

    it('protects admins and the acting admin from suspension', async () => {
      await http.patch(`${API}/admin/users/${adminId}/status`).set(auth(adminToken)).send({ status: 'SUSPENDED' }).expect(400);
      const another = await prisma.user.create({ data: { name: 'Admin 2', phone: '09120000005', passwordHash: 'x', role: Role.ADMIN } });
      await http.patch(`${API}/admin/users/${another.id}/status`).set(auth(adminToken)).send({ status: 'SUSPENDED' }).expect(403);
    });

    it('filters subscriptions by view and reports effective status', async () => {
      const shopB = await prisma.shop.findUniqueOrThrow({ where: { ownerId: B.id } });
      await prisma.subscription.update({ where: { userId: B.id }, data: { endDate: new Date(Date.now() + 3 * 86_400_000) } });
      const expiring = await http.get(`${API}/admin/subscriptions?view=expiring`).set(auth(adminToken)).expect(200);
      expect(expiring.body.data.map((s: { shop: { slug: string } }) => s.shop?.slug)).toEqual([shopB.slug]);
      await prisma.subscription.update({ where: { userId: B.id }, data: { endDate: new Date(Date.now() - 1000) } });
      const expired = await http.get(`${API}/admin/subscriptions?view=expired`).set(auth(adminToken)).expect(200);
      expect(expired.body.data[0]).toMatchObject({ sellerId: B.id, status: 'EXPIRED', remainingDays: 0 });
      await http.get(`${API}/admin/subscriptions?view=bogus`).set(auth(adminToken)).expect(400);
      await http.post(`${API}/admin/sellers/${B.id}/subscription/adjust-time`).set(auth(adminToken)).send({ days: 30, note: 'restore' }).expect(200);
    });

    it('reports platform totals, subscription mix and 12-month growth', async () => {
      const o = await http.get(`${API}/admin/overview`).set(auth(adminToken)).expect(200);
      expect(o.body.totals.users).toBeGreaterThanOrEqual(5);
      expect(o.body.totals.products).toBe(1);
      expect(o.body.totals.sellers).toBeGreaterThanOrEqual(3);
      const mix = o.body.subscriptionStatus;
      expect(mix.trial + mix.active).toBe(o.body.totals.activeSubscriptions);

      const g = await http.get(`${API}/admin/growth`).set(auth(adminToken)).expect(200);
      expect(g.body.months).toHaveLength(12);
      expect(g.body.users).toHaveLength(12);
      expect(g.body.users[11]).toBeGreaterThanOrEqual(5); // everyone registered this month
      expect(g.body.products[11]).toBe(1);
      await http.get(`${API}/admin/overview`).set(auth(A.token)).expect(403);
    });
  });
});
