import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PlanType, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const PASSWORD = 'CorrectHorse-Battery9';
type Acct = { id: string; token: string };

describe('Categories, search, favorites and saved stores (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let customer: Acct;
  let menId: string;
  let shirtsId: string;
  let s1: Acct; let s2: Acct; let s3: Acct; let s4: Acct;
  const productIds: Record<string, string> = {};
  let phoneSeq = 0;

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const names = (res: request.Response) => res.body.data.map((x: { name: string }) => x.name);
  const slugs = (res: request.Response) => res.body.data.map((x: { slug: string }) => x.slug);

  const newSeller = async (username: string, shopName: string, approve: boolean): Promise<Acct> => {
    const phone = `0914${String(++phoneSeq).padStart(7, '0')}`;
    const reg = await http.post(`${API}/auth/register`).send({ name: 'Seller', phone, password: PASSWORD, role: 'SELLER' }).expect(201);
    const s = { id: reg.body.user.id as string, token: reg.body.accessToken as string };
    await http.post(`${API}/seller/shop`).set(auth(s.token)).send({ username, shopName, address: 'Saveh, Main Street', phone: '09121112233' }).expect(201);
    if (approve) await http.post(`${API}/admin/sellers/${s.id}/approve`).set(auth(adminToken)).send({}).expect(200);
    return s;
  };

  const newProduct = async (s: Acct, name: string, categoryId: string, stock = 3) => {
    const r = await http.post(`${API}/seller/products`).set(auth(s.token))
      .send({ name, categoryId, variants: [{ size: 'M', color: 'Black', quantity: stock }] }).expect(201);
    productIds[name] = r.body.id;
  };

  const expire = (s: Acct) => prisma.subscription.update({ where: { userId: s.id }, data: { endDate: new Date(Date.now() - 1000) } });
  const restore = (s: Acct) =>
    http.post(`${API}/admin/sellers/${s.id}/subscription/adjust-time`).set(auth(adminToken)).send({ days: 30, note: 'restore' }).expect(200);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    http = request(app.getHttpServer());

    for (const t of ['SubscriptionHistory', 'AdminNote', 'AnalyticsEvent', 'Favorite', 'SavedShop', 'Report', 'ProductImage',
      'Variant', 'Product', 'Shop', 'Subscription', 'RefreshToken', 'User', 'FeaturedCollection', 'Category']) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
    }
    for (const p of [
      { type: PlanType.TRIAL, durationDays: 90, maxActiveProducts: 8 },
      { type: PlanType.ONE_MONTH, durationDays: 30, maxActiveProducts: 25 },
      { type: PlanType.SIX_MONTHS, durationDays: 180, maxActiveProducts: 25 },
      { type: PlanType.TWELVE_MONTHS, durationDays: 365, maxActiveProducts: 25 },
    ]) await prisma.plan.upsert({ where: { type: p.type }, update: p, create: p });

    await prisma.user.create({ data: { name: 'Admin', phone: '09120000008', passwordHash: await argon2.hash(PASSWORD), role: Role.ADMIN } });
    adminToken = (await http.post(`${API}/auth/login`).send({ identifier: '09120000008', password: PASSWORD }).expect(200)).body.accessToken;
    const reg = await http.post(`${API}/auth/register`).send({ name: 'Cust', phone: '09140009998', password: PASSWORD, role: 'CUSTOMER' }).expect(201);
    customer = { id: reg.body.user.id, token: reg.body.accessToken };
  });

  afterAll(async () => {
    await app.close();
  });

  // ───────────────────────── categories ─────────────────────────
  describe('categories', () => {
    it('admin creates categories; Persian names need a latin slug', async () => {
      const men = await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'Men' }).expect(201);
      expect(men.body.slug).toBe('men');
      menId = men.body.id;
      expect((await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'پیراهن' }).expect(400)).body.code).toBe('SLUG_REQUIRED');
      const shirts = await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'پیراهن', slug: 'shirts' }).expect(201);
      shirtsId = shirts.body.id;
      await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'Men Again', slug: 'men' }).expect(409);
      await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'Bad', slug: 'Bad Slug!' }).expect(400);
    });

    it('only admins manage categories', async () => {
      await http.post(`${API}/admin/categories`).set(auth(customer.token)).send({ name: 'Nope' }).expect(403);
      await http.get(`${API}/admin/categories`).expect(401);
    });

    it('public list shows active categories in order; disabled ones disappear immediately', async () => {
      const list = await http.get(`${API}/categories`).expect(200);
      expect(names({ body: { data: list.body } } as request.Response)).toEqual(['Men', 'پیراهن']);
      await http.patch(`${API}/admin/categories/${shirtsId}`).set(auth(adminToken)).send({ isActive: false }).expect(200);
      expect((await http.get(`${API}/categories`).expect(200)).body).toHaveLength(1);
      const admin = await http.get(`${API}/admin/categories`).set(auth(adminToken)).expect(200);
      expect(admin.body).toHaveLength(2);
      await http.patch(`${API}/admin/categories/${shirtsId}`).set(auth(adminToken)).send({ isActive: true }).expect(200);
    });

    it('reorders (must list every category exactly once)', async () => {
      await http.put(`${API}/admin/categories/order`).set(auth(adminToken)).send({ ids: [shirtsId, menId] }).expect(200);
      expect((await http.get(`${API}/categories`)).body.map((c: { slug: string }) => c.slug)).toEqual(['shirts', 'men']);
      await http.put(`${API}/admin/categories/order`).set(auth(adminToken)).send({ ids: [menId] }).expect(400);
      await http.put(`${API}/admin/categories/order`).set(auth(adminToken)).send({ ids: [menId, shirtsId] }).expect(200);
    });
  });

  // ───────────────────────── search ─────────────────────────
  describe('search', () => {
    beforeAll(async () => {
      s1 = await newSeller('urban_wear', 'Urban Wear', true);
      s2 = await newSeller('classic_tailor', 'Classic Tailor', true);
      s3 = await newSeller('ghost_store', 'Ghost Store', false); // never approved
      s4 = await newSeller('kian_wear', 'پوشاک كيان', true); // Arabic ك and ي in the stored name
      await newProduct(s1, 'Denim Jacket', menId);
      await newProduct(s1, 'Cotton Shirt', shirtsId);
      await newProduct(s2, 'Wool Coat', menId);
      await newProduct(s3, 'Ghost Jacket', menId);
      await newProduct(s4, 'کیف چرم', menId);
    });

    it('matches partially and case-insensitively; hidden stores never appear', async () => {
      for (const q of ['jacket', 'JACKET', 'jack']) {
        const r = await http.get(`${API}/search?q=${q}`).expect(200);
        expect(names(r)).toEqual(['Denim Jacket']);
      }
    });

    it('requires every word to match, in any order', async () => {
      expect(names(await http.get(`${API}/search?q=denim%20jack`).expect(200))).toEqual(['Denim Jacket']);
      expect(names(await http.get(`${API}/search?q=jack%20denim`).expect(200))).toEqual(['Denim Jacket']);
      expect((await http.get(`${API}/search?q=denim%20coat`).expect(200)).body.total).toBe(0);
    });

    it('matches on store name and category name', async () => {
      expect((await http.get(`${API}/search?q=urban`).expect(200)).body.total).toBe(2);
      const byCategory = await http.get(`${API}/search?q=men`).expect(200);
      expect(names(byCategory)).toEqual(expect.arrayContaining(['Denim Jacket', 'Wool Coat']));
      expect(names(byCategory)).not.toContain('Ghost Jacket');
    });

    it('treats Persian and Arabic letter forms as the same', async () => {
      const r = await http.get(`${API}/search?q=${encodeURIComponent('کیان')}&type=shops`).expect(200);
      expect(slugs(r)).toEqual(['kian_wear']);
    });

    it('wildcards are literal noise, not "match everything"', async () => {
      expect((await http.get(`${API}/search?q=${encodeURIComponent('%%')}`).expect(200)).body.total).toBe(0);
      expect((await http.get(`${API}/search?q=__`).expect(200)).body.total).toBe(0);
    });

    it('searches stores and filters stores by category', async () => {
      const shops = await http.get(`${API}/search?type=shops&q=wear`).expect(200);
      expect(slugs(shops)).toEqual(['urban_wear']);
      expect(shops.body.data[0].isVerified).toBe(true);
      expect(slugs(await http.get(`${API}/search?type=shops&categorySlug=shirts`).expect(200))).toEqual(['urban_wear']);
      expect(names(await http.get(`${API}/search?categorySlug=shirts`).expect(200))).toEqual(['Cotton Shirt']);
    });

    it('sorts by name and paginates with totals', async () => {
      const sorted = await http.get(`${API}/search?sort=name&limit=50`).expect(200);
      const latin = names(sorted).filter((n: string) => /^[A-Za-z]/.test(n));
      expect(latin).toEqual([...latin].sort());
      const page2 = await http.get(`${API}/search?limit=2&page=2`).expect(200);
      expect(page2.body).toMatchObject({ page: 2, limit: 2, total: 4, totalPages: 2 });
      expect(page2.body.data).toHaveLength(2);
    });

    it('rejects abusive parameters', async () => {
      await http.get(`${API}/search?q=a`).expect(400);
      await http.get(`${API}/search?limit=51`).expect(400);
      await http.get(`${API}/search?page=0`).expect(400);
      await http.get(`${API}/search?sort=price`).expect(400);
      await http.get(`${API}/search?foo=bar`).expect(400);
    });

    it('never exposes stock numbers or internal ids of the owner', async () => {
      const r = await http.get(`${API}/search?q=jacket`).expect(200);
      expect(JSON.stringify(r.body)).not.toMatch(/quantity|ownerId|shopId|endDate/);
    });

    it('a store disappears from search the instant its subscription ends (no cron)', async () => {
      await expire(s2);
      expect((await http.get(`${API}/search?q=coat`).expect(200)).body.total).toBe(0);
      expect((await http.get(`${API}/search?type=shops&q=classic`).expect(200)).body.total).toBe(0);
      await restore(s2);
      expect(names(await http.get(`${API}/search?q=coat`).expect(200))).toEqual(['Wool Coat']);
    });

    it('premium stores rank first, but normal stores are still listed', async () => {
      const shop = await prisma.shop.findUniqueOrThrow({ where: { ownerId: s2.id } });
      await http.patch(`${API}/admin/shops/${shop.id}/store-type`).set(auth(adminToken)).send({ storeType: 'PREMIUM', featuredOrder: 1 }).expect(200);
      const shops = await http.get(`${API}/search?type=shops`).expect(200);
      expect(slugs(shops)[0]).toBe('classic_tailor');
      expect(slugs(shops).sort()).toEqual(['classic_tailor', 'kian_wear', 'urban_wear']);
      expect(names(await http.get(`${API}/search`).expect(200))[0]).toBe('Wool Coat');
    });

    it('suggestions return stores, products and categories', async () => {
      expect((await http.get(`${API}/search/suggest?q=jack`).expect(200)).body.products.map((p: { name: string }) => p.name)).toEqual(['Denim Jacket']);
      expect((await http.get(`${API}/search/suggest?q=urb`).expect(200)).body.shops.map((s: { slug: string }) => s.slug)).toEqual(['urban_wear']);
      expect((await http.get(`${API}/search/suggest?q=men`).expect(200)).body.categories.map((c: { slug: string }) => c.slug)).toContain('men');
      await http.get(`${API}/search/suggest?q=a`).expect(400);
    });
  });

  // ───────────────────────── favorites ─────────────────────────
  describe('favorites', () => {
    it('is customer-only and requires login', async () => {
      await http.post(`${API}/favorites/products/${productIds['Denim Jacket']}`).expect(401);
      await http.post(`${API}/favorites/products/${productIds['Denim Jacket']}`).set(auth(s1.token)).expect(403);
    });

    it('saving is idempotent, and 10 parallel saves leave exactly one row', async () => {
      const id = productIds['Denim Jacket'];
      const results = await Promise.all(Array.from({ length: 10 }, () => http.post(`${API}/favorites/products/${id}`).set(auth(customer.token))));
      expect(results.every((r) => r.status === 200 && r.body.saved === true)).toBe(true);
      expect(await prisma.favorite.count({ where: { userId: customer.id, productId: id } })).toBe(1);
    });

    it('lists saved products and reports status for a page of ids', async () => {
      const list = await http.get(`${API}/favorites/products`).set(auth(customer.token)).expect(200);
      expect(names(list)).toEqual(['Denim Jacket']);
      expect(JSON.stringify(list.body)).not.toMatch(/quantity/);
      const id = productIds['Denim Jacket'];
      const status = await http.get(`${API}/favorites/products/status?ids=${id},${productIds['Wool Coat']}`).set(auth(customer.token)).expect(200);
      expect(status.body.saved).toEqual([id]);
      await http.get(`${API}/favorites/products/status`).set(auth(customer.token)).expect(400);
      await http.get(`${API}/favorites/products/status?ids=${Array.from({ length: 51 }, (_, i) => `x${i}`).join(',')}`).set(auth(customer.token)).expect(400);
    });

    it('cannot save hidden or non-existent products', async () => {
      await http.post(`${API}/favorites/products/${productIds['Ghost Jacket']}`).set(auth(customer.token)).expect(404);
      await http.post(`${API}/favorites/products/nope`).set(auth(customer.token)).expect(404);
    });

    it('products of an expired store vanish from the list (but stay saved) and return when it is restored', async () => {
      await expire(s1);
      const hidden = await http.get(`${API}/favorites/products`).set(auth(customer.token)).expect(200);
      expect(hidden.body.total).toBe(0);
      expect(await prisma.favorite.count({ where: { userId: customer.id } })).toBe(1);
      await restore(s1);
      expect((await http.get(`${API}/favorites/products`).set(auth(customer.token)).expect(200)).body.total).toBe(1);
    });

    it('one user cannot see or remove another user\'s favorites', async () => {
      const other = await http.post(`${API}/auth/register`).send({ name: 'Other', phone: '09140009997', password: PASSWORD, role: 'CUSTOMER' }).expect(201);
      const otherToken = other.body.accessToken as string;
      expect((await http.get(`${API}/favorites/products`).set(auth(otherToken)).expect(200)).body.total).toBe(0);
      await http.delete(`${API}/favorites/products/${productIds['Denim Jacket']}`).set(auth(otherToken)).expect(204);
      expect(await prisma.favorite.count({ where: { userId: customer.id } })).toBe(1);
    });

    it('removing is idempotent', async () => {
      const id = productIds['Denim Jacket'];
      await http.delete(`${API}/favorites/products/${id}`).set(auth(customer.token)).expect(204);
      await http.delete(`${API}/favorites/products/${id}`).set(auth(customer.token)).expect(204);
      expect((await http.get(`${API}/favorites/products`).set(auth(customer.token)).expect(200)).body.total).toBe(0);
    });
  });

  // ───────────────────────── saved stores ─────────────────────────
  describe('saved stores', () => {
    let urbanId: string;
    beforeAll(async () => {
      urbanId = (await http.get(`${API}/shops/urban_wear`).expect(200)).body.id;
    });

    it('is customer-only', async () => {
      await http.post(`${API}/saved-shops/${urbanId}`).set(auth(s1.token)).expect(403);
      await http.get(`${API}/saved-shops`).expect(401);
    });

    it('saving is idempotent and race-safe', async () => {
      const results = await Promise.all(Array.from({ length: 10 }, () => http.post(`${API}/saved-shops/${urbanId}`).set(auth(customer.token))));
      expect(results.every((r) => r.status === 200)).toBe(true);
      expect(await prisma.savedShop.count({ where: { userId: customer.id, shopId: urbanId } })).toBe(1);
      const list = await http.get(`${API}/saved-shops`).set(auth(customer.token)).expect(200);
      expect(slugs(list)).toEqual(['urban_wear']);
      expect((await http.get(`${API}/saved-shops/status?ids=${urbanId},zzz`).set(auth(customer.token)).expect(200)).body.saved).toEqual([urbanId]);
    });

    it('cannot save a hidden store; an expired store leaves the list', async () => {
      const ghost = await prisma.shop.findUniqueOrThrow({ where: { ownerId: s3.id } });
      await http.post(`${API}/saved-shops/${ghost.id}`).set(auth(customer.token)).expect(404);
      await expire(s1);
      expect((await http.get(`${API}/saved-shops`).set(auth(customer.token)).expect(200)).body.total).toBe(0);
      await restore(s1);
      expect((await http.get(`${API}/saved-shops`).set(auth(customer.token)).expect(200)).body.total).toBe(1);
    });

    it('removing is idempotent', async () => {
      await http.delete(`${API}/saved-shops/${urbanId}`).set(auth(customer.token)).expect(204);
      await http.delete(`${API}/saved-shops/${urbanId}`).set(auth(customer.token)).expect(204);
      expect((await http.get(`${API}/saved-shops`).set(auth(customer.token)).expect(200)).body.total).toBe(0);
    });
  });

  describe('category deletion rules', () => {
    it('cannot delete a category that has products; can delete an empty one', async () => {
      const res = await http.delete(`${API}/admin/categories/${menId}`).set(auth(adminToken)).expect(409);
      expect(res.body.code).toBe('CATEGORY_IN_USE');
      const empty = await http.post(`${API}/admin/categories`).set(auth(adminToken)).send({ name: 'Temp', slug: 'temp' }).expect(201);
      await http.delete(`${API}/admin/categories/${empty.body.id}`).set(auth(adminToken)).expect(204);
      await http.delete(`${API}/admin/categories/${empty.body.id}`).set(auth(adminToken)).expect(404);
    });
  });
});
