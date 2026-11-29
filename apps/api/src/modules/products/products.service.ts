import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { paginate, skipOf } from '../../common/pagination';
import { productSlug } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { SellerAccessService } from '../shops/seller-access.service';
import { StorageService } from '../uploads/storage.service';
import {
  AdjustStockDto, CreateProductDto, MyProductsQueryDto, UpdateProductDto, UpdateVariantDto, VariantInputDto,
} from './dto/product.dto';
import { MAX_VARIANT_QUANTITY, MAX_VARIANTS_PER_PRODUCT, TX_OPTIONS } from './products.constants';

export const SELLER_PRODUCT_SELECT = {
  id: true, name: true, slug: true, description: true, isActive: true, createdAt: true, updatedAt: true,
  category: { select: { id: true, name: true, slug: true } },
  images: { select: { id: true, imageUrl: true, displayOrder: true }, orderBy: { displayOrder: 'asc' } },
  variants: { select: { id: true, size: true, color: true, quantity: true }, orderBy: [{ size: 'asc' }, { color: 'asc' }] },
} satisfies Prisma.ProductSelect;

const VARIANT_SELECT = { id: true, size: true, color: true, quantity: true } satisfies Prisma.VariantSelect;

const isUnique = (e: unknown, field?: string): boolean =>
  e instanceof Prisma.PrismaClientKnownRequestError &&
  e.code === 'P2002' &&
  (!field || String(e.meta?.target ?? '').includes(field));

function assertDistinctVariants(variants: VariantInputDto[] | undefined): void {
  if (!variants) return;
  const seen = new Set<string>();
  for (const v of variants) {
    const k = `${v.size.toLowerCase()}|${v.color.toLowerCase()}`;
    if (seen.has(k)) throw new AppException(400, 'DUPLICATE_VARIANT', `Variant ${v.size}/${v.color} is listed twice`);
    seen.add(k);
  }
}

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SellerAccessService,
    private readonly storage: StorageService,
  ) {}

  // ───────── Products ─────────

  async create(userId: string, dto: CreateProductDto) {
    await this.access.assertMayEdit(userId);
    assertDistinctVariants(dto.variants);

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          // The shop row lock serialises every "occupies a slot" operation for this seller, so two parallel
          // requests can never both pass the limit check.
          const shop = await this.lockOwnShop(tx, userId);
          await this.assertCategoryUsable(tx, dto.categoryId);
          const isActive = dto.isActive ?? true;
          if (isActive) await this.assertSlotAvailable(tx, userId, shop.id);

          return tx.product.create({
            data: {
              shopId: shop.id,
              categoryId: dto.categoryId,
              name: dto.name,
              slug: productSlug(dto.name),
              description: dto.description,
              isActive,
              ...(dto.variants?.length
                ? { variants: { create: dto.variants.map((v) => ({ size: v.size, color: v.color, quantity: v.quantity })) } }
                : {}),
            },
            select: SELLER_PRODUCT_SELECT,
          });
        }, TX_OPTIONS);
      } catch (err) {
        if (isUnique(err, 'slug') && attempt < 2) continue; // vanishingly rare random-suffix collision
        throw err;
      }
    }
    throw new AppException(500, 'SLUG_GENERATION_FAILED', 'Could not create the product, please retry');
  }

  async listMine(userId: string, query: MyProductsQueryDto) {
    const q = query.q?.trim();
    const where: Prisma.ProductWhereInput = {
      shop: { ownerId: userId, deletedAt: null },
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: skipOf(query), take: query.limit, select: SELLER_PRODUCT_SELECT,
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(rows, total, query);
  }

  async getMine(userId: string, productId: string) {
    const p = await this.prisma.product.findFirst({
      where: { id: productId, shop: { ownerId: userId, deletedAt: null } },
      select: SELLER_PRODUCT_SELECT,
    });
    // Someone else's product is reported exactly like a missing one: no information leak.
    if (!p) throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    return p;
  }

  async update(userId: string, productId: string, dto: UpdateProductDto) {
    await this.access.assertMayEdit(userId);
    return this.prisma.$transaction(async (tx) => {
      const shop = await this.lockOwnShop(tx, userId);
      const current = await tx.product.findFirst({
        where: { id: productId, shopId: shop.id }, select: { id: true, isActive: true, categoryId: true },
      });
      if (!current) throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');

      if (dto.categoryId && dto.categoryId !== current.categoryId) await this.assertCategoryUsable(tx, dto.categoryId);
      if (dto.isActive === true && !current.isActive) await this.assertSlotAvailable(tx, userId, shop.id);

      return tx.product.update({
        where: { id: current.id },
        data: { name: dto.name, description: dto.description, categoryId: dto.categoryId, isActive: dto.isActive },
        select: SELLER_PRODUCT_SELECT,
      });
    }, TX_OPTIONS);
  }

  async remove(userId: string, productId: string): Promise<void> {
    await this.access.assertMayEdit(userId);
    const imageUrls = await this.prisma.$transaction(async (tx) => {
      const shop = await this.lockOwnShop(tx, userId);
      const p = await tx.product.findFirst({
        where: { id: productId, shopId: shop.id }, select: { id: true, images: { select: { imageUrl: true } } },
      });
      if (!p) throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');
      await tx.product.delete({ where: { id: p.id } }); // variants, images, favorites cascade; analytics keep the shop link
      return p.images.map((i) => i.imageUrl);
    }, TX_OPTIONS);

    // Files are removed after the commit; a failure leaves an orphan file, never a broken database.
    for (const url of imageUrls) {
      const key = this.storage.keyFromUrl(url);
      if (key) await this.storage.delete(key).catch((e: unknown) => this.logger.warn(`Image cleanup failed: ${String(e)}`));
    }
  }

  // ───────── Variants & inventory ─────────

  async addVariant(userId: string, productId: string, dto: VariantInputDto) {
    await this.access.assertMayEdit(userId);
    await this.assertOwned(userId, productId);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
        const count = await tx.variant.count({ where: { productId } });
        if (count >= MAX_VARIANTS_PER_PRODUCT) {
          throw new AppException(409, 'VARIANT_LIMIT_REACHED', `A product can have at most ${MAX_VARIANTS_PER_PRODUCT} variants`);
        }
        return tx.variant.create({
          data: { productId, size: dto.size, color: dto.color, quantity: dto.quantity },
          select: VARIANT_SELECT,
        });
      }, TX_OPTIONS);
    } catch (err) {
      if (isUnique(err)) throw new AppException(409, 'VARIANT_EXISTS', 'This size/color combination already exists');
      throw err;
    }
  }

  async updateVariant(userId: string, productId: string, variantId: string, dto: UpdateVariantDto) {
    await this.access.assertMayEdit(userId);
    await this.assertOwned(userId, productId);
    if (dto.size === undefined && dto.color === undefined && dto.quantity === undefined) {
      throw new AppException(400, 'NO_CHANGES', 'Nothing to update');
    }
    try {
      const res = await this.prisma.variant.updateMany({
        where: { id: variantId, productId }, // productId pins the variant to the product we just ownership-checked
        data: { size: dto.size, color: dto.color, quantity: dto.quantity },
      });
      if (res.count === 0) throw new AppException(404, 'VARIANT_NOT_FOUND', 'Variant not found');
    } catch (err) {
      if (isUnique(err)) throw new AppException(409, 'VARIANT_EXISTS', 'This size/color combination already exists');
      throw err;
    }
    return this.prisma.variant.findUniqueOrThrow({ where: { id: variantId }, select: VARIANT_SELECT });
  }

  async removeVariant(userId: string, productId: string, variantId: string): Promise<void> {
    await this.access.assertMayEdit(userId);
    await this.assertOwned(userId, productId);
    const res = await this.prisma.variant.deleteMany({ where: { id: variantId, productId } });
    if (res.count === 0) throw new AppException(404, 'VARIANT_NOT_FOUND', 'Variant not found');
  }

  /** Atomic stock change. The guard lives inside the UPDATE itself, so concurrent decrements cannot oversell or go negative. */
  async adjustStock(userId: string, productId: string, variantId: string, dto: AdjustStockDto) {
    await this.access.assertMayEdit(userId);
    await this.assertOwned(userId, productId);
    const guard = dto.delta < 0 ? { gte: -dto.delta } : { lte: MAX_VARIANT_QUANTITY - dto.delta };
    const res = await this.prisma.variant.updateMany({
      where: { id: variantId, productId, quantity: guard },
      data: { quantity: { increment: dto.delta } },
    });
    if (res.count === 0) {
      const exists = await this.prisma.variant.findFirst({ where: { id: variantId, productId }, select: { id: true } });
      if (!exists) throw new AppException(404, 'VARIANT_NOT_FOUND', 'Variant not found');
      throw new AppException(409, dto.delta < 0 ? 'INSUFFICIENT_STOCK' : 'QUANTITY_LIMIT', 'Stock cannot go below zero or above the maximum');
    }
    return this.prisma.variant.findUniqueOrThrow({ where: { id: variantId }, select: VARIANT_SELECT });
  }

  // ───────── Shared helpers ─────────

  async assertOwned(userId: string, productId: string): Promise<{ id: string; shopId: string }> {
    const p = await this.prisma.product.findFirst({
      where: { id: productId, shop: { ownerId: userId, deletedAt: null } }, select: { id: true, shopId: true },
    });
    if (!p) throw new AppException(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    return p;
  }

  private async lockOwnShop(tx: Prisma.TransactionClient, userId: string): Promise<{ id: string }> {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shop" WHERE "ownerId" = ${userId} AND "deletedAt" IS NULL FOR UPDATE`;
    if (!rows[0]) throw new AppException(409, 'SHOP_REQUIRED', 'Create your store before managing products');
    return rows[0];
  }

  private async assertCategoryUsable(tx: Prisma.TransactionClient, categoryId: string): Promise<void> {
    const c = await tx.category.findFirst({ where: { id: categoryId, isActive: true }, select: { id: true } });
    if (!c) throw new AppException(400, 'INVALID_CATEGORY', 'Category does not exist or is disabled');
  }

  /** The plan's limit is data (Plan.maxActiveProducts), not code. Call only while holding the shop row lock. */
  private async assertSlotAvailable(tx: Prisma.TransactionClient, userId: string, shopId: string): Promise<void> {
    const sub = await tx.subscription.findUnique({
      where: { userId }, select: { plan: { select: { maxActiveProducts: true } } },
    });
    if (!sub) throw new AppException(409, 'NO_SUBSCRIPTION', 'No subscription found for this seller');
    const current = await tx.product.count({ where: { shopId, isActive: true } });
    const limit = sub.plan.maxActiveProducts;
    if (current >= limit) {
      throw new AppException(409, 'PRODUCT_LIMIT_REACHED', `Your plan allows ${limit} active products`, { limit, current });
    }
  }
}
