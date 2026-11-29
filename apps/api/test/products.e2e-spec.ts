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

describe('Products, inventory, limits and uploads (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let adminToken: string;
  let categoryId: string;
  let disabledCategoryId: string;
  let A: { id: string; token: string };
  let B: { id: string; token: string };

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  let phoneSeq = 0;

  const newSeller = async (username: string, approve = true) => {
    const phone = `0913${String(++phoneSeq).padStart(7, '0')}`;
    const reg = await http.post(`${API}/auth/register`).send({ name: 'Seller', phone, password: PASSWORD, role: 'SELLER' }).expect(201);
    const s = { id: reg.body.user.id as string, token: reg.body.accessToken as string };
    await http.post(`${API}/seller/shop`).set(auth(s.token)).send({ username, shopName: `Shop ${username}`, address: 'Saveh, Main Street', phone: '09121112233' }).expect(201);
    if (approve) await http.post(`${API}/admin/sellers/${s.id}/approve`).set(auth(adminToken)).send({}).expect(200);
    return s;
  };

  const createProduct = (token: string, over: Record<string, unknown> = {}) =>
    http.post(`${API}/seller/products`).set(auth(token)).send({ name: 'Linen Shirt', categoryId, ...over });

  const png = (w: number, h: number) =>
    sharp({ create: { width: w, height: h, channels: 3, background: '#888888' } }).png().toBuffer();

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    http = request(app.getHttpServer());

    for (const t of ['SubscriptionHistory', 'AdminNote', 'AnalyticsEvent', 'Favorite', 'SavedShop', 'Report', 'ProductImage',
      'Variant', 'Product', 'Shop', 'Subscription', 'RefreshToken', 'User', 'Category']) {
      await prisma.$executeRawUnsafe(`DELETE FROM "${t}"`);
    }
    for (const p of [
      { type: PlanType.TRIAL, durationDays: 90, maxActiveProducts: 8 },
      { type: PlanType.ONE_MONTH, durationDays: 30, maxActiveProducts: 25 },
      { type: PlanType.SIX_MONTHS, durationDays: 180, maxActiveProducts: 25 },
      { type: PlanType.TWELVE_MONTHS, durationDays: 365, maxActiveProducts: 25 },
    ]) await prisma.plan.upsert({ where: { type: p.type }, update: p, create: p });

    categoryId = (await prisma.category.create({ data: { name: 'Men', slug: 'men' } })).id;
    disabledCategoryId = (await prisma.category.create({ data: { name: 'Old', slug: 'old', isActive: false } })).id;

    await prisma.user.create({ data: { name: 'Admin', phone: '09120000009', passwordHash: await argon2.hash(PASSWORD), role: Role.ADMIN } });
    adminToken = (await http.post(`${API}/auth/login`).send({ identifier: '09120000009', password: PASSWORD }).expect(200)).body.accessToken;

    A = await newSeller('seller_a');
    B = await newSeller('seller_b');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('product creation', () => {
    it('creates a product with variants', async () => {
      const res = await createProduct(A.token, {
        name: 'Oxford Shirt', description: 'Cotton',
        variants: [{ size: 'M', color: 'White', quantity: 5 }, { size: 'L', color: 'White', quantity: 3 }],
      }).expect(201);
      expect(res.body.slug).toMatch(/^oxford-shirt-[0-9a-f]{8}$/);
      expect(res.body.variants).toHaveLength(2);
      expect(res.body.isActive).toBe(true);
    });

    it('rejects unknown, disabled categories and bad input', async () => {
      await createProduct(A.token, { categoryId: 'does-not-exist' }).expect(400);
      const res = await createProduct(A.token, { categoryId: disabledCategoryId }).expect(400);
      expect(res.body.code).toBe('INVALID_CATEGORY');
      await createProduct(A.token, { name: 'x' }).expect(400);
      await createProduct(A.token, { shopId: 'x' }).expect(400); // shopId from the client is never accepted
      await createProduct(A.token, { variants: [{ size: 'M', color: 'Red', quantity: -1 }] }).expect(400);
      await createProduct(A.token, { variants: [{ size: 'M', color: 'Red', quantity: 1 }, { size: 'm', color: 'red', quantity: 2 }] }).expect(400);
    });

    it('customers cannot create products', async () => {
      const reg = await http.post(`${API}/auth/register`).send({ name: 'Cust', phone: '09130009999', password: PASSWORD, role: 'CUSTOMER' }).expect(201);
      await createProduct(reg.body.accessToken).expect(403);
    });
  });

  describe('trial product limit (8)', () => {
    let S: { id: string; token: string };
    const ids: string[] = [];

    it('allows 8 active products and rejects the 9th', async () => {
      S = await newSeller('limit_seller');
      for (let i = 1; i <= 8; i++) {
        const r = await createProduct(S.token, { name: `Item ${i}` }).expect(201);
        ids.push(r.body.id);
      }
      const ninth = await createProduct(S.token, { name: 'Item 9' }).expect(409);
      expect(ninth.body).toMatchObject({ code: 'PRODUCT_LIMIT_REACHED', details: { limit: 8, current: 8 } });
    });

    it('inactive products do not count, but cannot be activated past the limit', async () => {
      const draft = await createProduct(S.token, { name: 'Draft', isActive: false }).expect(201);
      await http.patch(`${API}/seller/products/${draft.body.id}`).set(auth(S.token)).send({ isActive: true }).expect(409);
    });

    it('deactivating one frees a slot; reactivating beyond the limit is refused', async () => {
      await http.patch(`${API}/seller/products/${ids[0]}`).set(auth(S.token)).send({ isActive: false }).expect(200);
      await createProduct(S.token, { name: 'Replacement' }).expect(201);
      await http.patch(`${API}/seller/products/${ids[0]}`).set(auth(S.token)).send({ isActive: true }).expect(409);
    });

    it('a paid plan raises the limit without any code change', async () => {
      await http.post(`${API}/admin/sellers/${S.id}/subscription/activate-plan`).set(auth(adminToken)).send({ planType: 'ONE_MONTH' }).expect(200);
      await createProduct(S.token, { name: 'After upgrade' }).expect(201);
    });
  });

  describe('race conditions', () => {
    it('12 parallel creations on a trial account produce EXACTLY 8 products', async () => {
      const R = await newSeller('race_seller');
      const results = await Promise.all(Array.from({ length: 12 }, (_, i) => createProduct(R.token, { name: `Race ${i}` })));
      const codes = results.map((r) => r.status).sort();
      expect(codes.filter((c) => c === 201)).toHaveLength(8);
      expect(codes.filter((c) => c === 409)).toHaveLength(4);
      const shop = await prisma.shop.findUniqueOrThrow({ where: { ownerId: R.id } });
      expect(await prisma.product.count({ where: { shopId: shop.id, isActive: true } })).toBe(8);
    });

    it('10 parallel stock decrements on 5 units succeed exactly 5 times and never go negative', async () => {
      const p = await createProduct(A.token, { name: 'Stock Test', variants: [{ size: 'S', color: 'Blue', quantity: 5 }] }).expect(201);
      const variantId = p.body.variants[0].id as string;
      const url = `${API}/seller/products/${p.body.id}/variants/${variantId}/adjust-stock`;
      const results = await Promise.all(Array.from({ length: 10 }, () => http.post(url).set(auth(A.token)).send({ delta: -1 })));
      expect(results.filter((r) => r.status === 200)).toHaveLength(5);
      expect(results.filter((r) => r.status === 409 && r.body.code === 'INSUFFICIENT_STOCK')).toHaveLength(5);
      expect((await prisma.variant.findUniqueOrThrow({ where: { id: variantId } })).quantity).toBe(0);
    });
  });

  describe('inventory rules', () => {
    it('never allows negative stock, and rejects direct negative values', async () => {
      const p = await createProduct(A.token, { name: 'Inv', variants: [{ size: 'M', color: 'Red', quantity: 2 }] }).expect(201);
      const base = `${API}/seller/products/${p.body.id}/variants/${p.body.variants[0].id}`;
      await http.post(`${base}/adjust-stock`).set(auth(A.token)).send({ delta: -3 }).expect(409);
      await http.patch(base).set(auth(A.token)).send({ quantity: -1 }).expect(400);
      const ok = await http.post(`${base}/adjust-stock`).set(auth(A.token)).send({ delta: -2 }).expect(200);
      expect(ok.body.quantity).toBe(0);
    });

    it('rejects duplicate size/color combinations', async () => {
      const p = await createProduct(A.token, { name: 'Dup', variants: [{ size: 'M', color: 'Red', quantity: 1 }] }).expect(201);
      await http.post(`${API}/seller/products/${p.body.id}/variants`).set(auth(A.token)).send({ size: 'M', color: 'Red', quantity: 1 }).expect(409);
    });
  });

  describe('ownership', () => {
    it("seller B cannot read, edit, delete or alter seller A's product", async () => {
      const p = (await createProduct(A.token, { name: 'Private A', variants: [{ size: 'M', color: 'Red', quantity: 4 }] }).expect(201)).body;
      const base = `${API}/seller/products/${p.id}`;
      await http.get(base).set(auth(B.token)).expect(404);
      await http.patch(base).set(auth(B.token)).send({ name: 'Hacked' }).expect(404);
      await http.delete(base).set(auth(B.token)).expect(404);
      await http.post(`${base}/variants`).set(auth(B.token)).send({ size: 'XL', color: 'Red', quantity: 1 }).expect(404);
      await http.patch(`${base}/variants/${p.variants[0].id}`).set(auth(B.token)).send({ quantity: 999 }).expect(404);
      await http.post(`${base}/variants/${p.variants[0].id}/adjust-stock`).set(auth(B.token)).send({ delta: -1 }).expect(404);
      await http.put(`${base}/images/order`).set(auth(B.token)).send({ imageIds: ['x'] }).expect(404);
      const png1 = await png(400, 400);
      await http.post(`${base}/images`).set(auth(B.token)).attach('file', png1, { filename: 'a.png', contentType: 'image/png' }).expect(404);

      const after = await prisma.product.findUniqueOrThrow({ where: { id: p.id }, include: { variants: true } });
      expect(after.name).toBe('Private A');
      expect(after.variants).toHaveLength(1);
      expect(after.variants[0].quantity).toBe(4);
    });

    it("a variant id of another product cannot be smuggled through your own product's URL", async () => {
      const mine = (await createProduct(B.token, { name: 'Mine B' }).expect(201)).body;
      const theirs = (await createProduct(A.token, { name: 'Theirs A', variants: [{ size: 'M', color: 'Red', quantity: 4 }] }).expect(201)).body;
      await http.post(`${API}/seller/products/${mine.id}/variants/${theirs.variants[0].id}/adjust-stock`).set(auth(B.token)).send({ delta: -1 }).expect(404);
      expect((await prisma.variant.findUniqueOrThrow({ where: { id: theirs.variants[0].id } })).quantity).toBe(4);
    });
  });

  describe('public catalogue and visibility', () => {
    let slug: string;
    let shopSlug: string;

    it('shows active products of visible stores, with stock as a flag only', async () => {
      const p = (await createProduct(A.token, { name: 'Public Tee', variants: [{ size: 'M', color: 'Black', quantity: 2 }, { size: 'L', color: 'Black', quantity: 0 }] }).expect(201)).body;
      slug = p.slug;
      shopSlug = 'seller_a';
      const detail = await http.get(`${API}/shops/${shopSlug}/products/${slug}`).expect(200);
      expect(detail.body.inStock).toBe(true);
      expect(detail.body.variants).toEqual([{ size: 'L', color: 'Black', inStock: false }, { size: 'M', color: 'Black', inStock: true }]);
      expect(JSON.stringify(detail.body)).not.toMatch(/quantity|ownerId|shopId/);
      expect(detail.body.shop.isVerified).toBe(true);

      const list = await http.get(`${API}/products?categorySlug=men&limit=50`).expect(200);
      expect(list.body.data.map((x: { slug: string }) => x.slug)).toContain(slug);
      expect(list.body.limit).toBe(50);
      await http.get(`${API}/products?limit=51`).expect(400);
    });

    it('hides inactive products', async () => {
      const p = (await createProduct(A.token, { name: 'Hidden Tee', isActive: false }).expect(201)).body;
      await http.get(`${API}/shops/seller_a/products/${p.slug}`).expect(404);
    });

    it('hides everything the moment the subscription expires (no cron needed) and when the seller is suspended', async () => {
      await prisma.subscription.update({ where: { userId: A.id }, data: { endDate: new Date(Date.now() - 1000) } });
      await http.get(`${API}/shops/${shopSlug}/products/${slug}`).expect(404);
      await http.get(`${API}/shops/${shopSlug}/products`).expect(404);
      const list = await http.get(`${API}/products?limit=50`).expect(200);
      expect(list.body.data.map((x: { slug: string }) => x.slug)).not.toContain(slug);

      await http.post(`${API}/admin/sellers/${A.id}/subscription/adjust-time`).set(auth(adminToken)).send({ days: 30, note: 'restore' }).expect(200);
      await http.get(`${API}/shops/${shopSlug}/products/${slug}`).expect(200);
      await http.post(`${API}/admin/sellers/${A.id}/suspend`).set(auth(adminToken)).send({ note: 'test' }).expect(200);
      await http.get(`${API}/shops/${shopSlug}/products/${slug}`).expect(404);
      await createProduct(A.token, { name: 'While suspended' }).expect(403);
      await http.post(`${API}/admin/sellers/${A.id}/reactivate`).set(auth(adminToken)).send({}).expect(200);
    });
  });

  describe('image uploads', () => {
    let productId: string;
    beforeAll(async () => {
      productId = (await createProduct(B.token, { name: 'Image Product' }).expect(201)).body.id;
    });

    it('accepts a valid image, re-encodes it to WebP and serves it', async () => {
      const res = await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', await png(1200, 900), { filename: 'photo.PNG', contentType: 'image/png' }).expect(201);
      expect(res.body.imageUrl).toMatch(/\.webp$/);
      expect(res.body.imageUrl).not.toMatch(/photo/i); // client filename is never used
      const served = await request(app.getHttpServer()).get(new URL(res.body.imageUrl).pathname).expect(200);
      expect(served.headers['content-type']).toMatch(/image\/webp/);
    });

    it('rejects a non-image disguised as a PNG (real bytes are checked, not the header)', async () => {
      const res = await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', Buffer.from('<?php system($_GET["c"]); ?>'), { filename: 'evil.png', contentType: 'image/png' }).expect(400);
      expect(res.body.code).toBe('INVALID_IMAGE');
    });

    it('rejects wrong extensions and MIME types, tiny images, and missing files', async () => {
      const img = await png(400, 400);
      expect((await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', img, { filename: 'a.exe', contentType: 'image/png' }).expect(400)).body.code).toBe('INVALID_FILE_TYPE');
      expect((await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', img, { filename: 'a.png', contentType: 'text/html' }).expect(400)).body.code).toBe('INVALID_FILE_TYPE');
      expect((await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', await png(50, 50), { filename: 'tiny.png', contentType: 'image/png' }).expect(400)).body.code).toBe('IMAGE_TOO_SMALL');
      expect((await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token)).expect(400)).body.code).toBe('NO_FILE');
    });

    it('rejects files over 5 MB', async () => {
      const big = Buffer.alloc(5 * 1024 * 1024 + 1024, 1);
      await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', big, { filename: 'big.png', contentType: 'image/png' }).expect(413);
    });

    it('enforces the 6-image limit, supports reordering and deletion', async () => {
      const img = await png(400, 400);
      for (let i = 0; i < 5; i++) {
        await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token)).attach('file', img, { filename: 'a.png', contentType: 'image/png' }).expect(201);
      }
      expect((await http.post(`${API}/seller/products/${productId}/images`).set(auth(B.token))
        .attach('file', img, { filename: 'a.png', contentType: 'image/png' }).expect(409)).body.code).toBe('IMAGE_LIMIT_REACHED');

      const imgs = (await http.get(`${API}/seller/products/${productId}`).set(auth(B.token)).expect(200)).body.images as { id: string }[];
      const reversed = imgs.map((i) => i.id).reverse();
      const re = await http.put(`${API}/seller/products/${productId}/images/order`).set(auth(B.token)).send({ imageIds: reversed }).expect(200);
      expect(re.body.map((i: { id: string }) => i.id)).toEqual(reversed);
      await http.put(`${API}/seller/products/${productId}/images/order`).set(auth(B.token)).send({ imageIds: reversed.slice(1) }).expect(400);

      await http.delete(`${API}/seller/products/${productId}/images/${reversed[0]}`).set(auth(B.token)).expect(204);
      expect(await prisma.productImage.count({ where: { productId } })).toBe(5);
    });

    it('deleting a product removes its variants and images', async () => {
      await http.delete(`${API}/seller/products/${productId}`).set(auth(B.token)).expect(204);
      expect(await prisma.productImage.count({ where: { productId } })).toBe(0);
      await http.get(`${API}/seller/products/${productId}`).set(auth(B.token)).expect(404);
    });

    it('shop profile and cover images upload and replace', async () => {
      const first = await http.post(`${API}/seller/shop/profile-image`).set(auth(B.token))
        .attach('file', await png(600, 600), { filename: 'p.png', contentType: 'image/png' }).expect(201);
      expect(first.body.profileImage).toMatch(/\.webp$/);
      const second = await http.post(`${API}/seller/shop/profile-image`).set(auth(B.token))
        .attach('file', await png(600, 600), { filename: 'p.png', contentType: 'image/png' }).expect(201);
      expect(second.body.profileImage).not.toBe(first.body.profileImage);
      await http.post(`${API}/seller/shop/cover-image`).set(auth(B.token))
        .attach('file', await png(1600, 600), { filename: 'c.png', contentType: 'image/png' }).expect(201);
    });
  });
});
