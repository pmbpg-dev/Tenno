import { Injectable, Logger } from '@nestjs/common';
import { BannerType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AppException } from '../../common/app.exception';
import { slugify } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { CacheNS, CacheService } from '../cache/cache.service';
import { ImageProcessorService } from '../uploads/image-processor.service';
import { StorageService } from '../uploads/storage.service';
import { CreateBannerDto, CreateCollectionDto, UpdateBannerDto, UpdateCollectionDto } from './dto/content.dto';
import { isOurContentKey } from './link-rules';

const BANNER_ADMIN = {
  id: true, type: true, title: true, description: true, imageUrl: true, ctaLabel: true, linkUrl: true,
  displayOrder: true, isActive: true, createdAt: true,
} satisfies Prisma.BannerSelect;
const COLLECTION_ADMIN = {
  id: true, slug: true, title: true, description: true, imageUrl: true, categoryId: true,
  displayOrder: true, isActive: true, category: { select: { name: true, slug: true } },
} satisfies Prisma.FeaturedCollectionSelect;

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
const isMissing = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025';
const MAX_ITEMS = 100;

@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly images: ImageProcessorService,
    private readonly storage: StorageService,
  ) {}

  // ───────── Images ─────────

  async uploadImage(kind: 'banner' | 'collection', file: Express.Multer.File): Promise<{ imageUrl: string }> {
    const processed = await this.images.process(file.buffer, kind === 'banner' ? 'BANNER' : 'COLLECTION');
    const imageUrl = await this.storage.put(`content/${kind}/${randomUUID()}.webp`, processed.buffer, 'image/webp');
    return { imageUrl };
  }

  /** Only images uploaded through uploadImage() are accepted: no external URLs can be injected into the homepage. */
  private assertOurImage(url: string): void {
    if (!isOurContentKey(this.storage.keyFromUrl(url))) {
      throw new AppException(400, 'INVALID_IMAGE_URL', 'Use an image uploaded through the admin upload endpoint');
    }
  }

  /** Deletes the stored file, unless another banner or collection still uses the same image. Never throws. */
  private async deleteImage(url: string | null | undefined): Promise<void> {
    const key = url ? this.storage.keyFromUrl(url) : null;
    if (!url || !isOurContentKey(key)) return;
    const [banners, collections] = await Promise.all([
      this.prisma.banner.count({ where: { imageUrl: url } }),
      this.prisma.featuredCollection.count({ where: { imageUrl: url } }),
    ]);
    if (banners + collections > 0) return;
    await this.storage.delete(key).catch((e: unknown) => this.logger.warn(`Image cleanup failed: ${String(e)}`));
  }

  // ───────── Banners ─────────

  listPublicBanners(type?: BannerType) {
    return this.cache.getOrSet(CacheNS.CONTENT, `banners:${type ?? 'all'}`, 300, async () => ({
      value: await this.prisma.banner.findMany({
        where: { isActive: true, ...(type ? { type } : {}) }, orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }], take: MAX_ITEMS,
        select: { id: true, type: true, title: true, description: true, imageUrl: true, ctaLabel: true, linkUrl: true },
      }),
    }));
  }

  listAdminBanners() {
    return this.prisma.banner.findMany({ orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }], take: MAX_ITEMS, select: BANNER_ADMIN });
  }

  async createBanner(dto: CreateBannerDto) {
    this.assertOurImage(dto.imageUrl);
    const max = await this.prisma.banner.aggregate({ _max: { displayOrder: true } });
    return this.prisma.banner.create({ data: { ...dto, displayOrder: (max._max.displayOrder ?? -1) + 1 }, select: BANNER_ADMIN });
  }

  async updateBanner(id: string, dto: UpdateBannerDto) {
    if (dto.imageUrl) this.assertOurImage(dto.imageUrl);
    const before = await this.prisma.banner.findUnique({ where: { id }, select: { imageUrl: true } });
    if (!before) throw new AppException(404, 'BANNER_NOT_FOUND', 'Banner not found');
    const updated = await this.prisma.banner.update({ where: { id }, data: dto, select: BANNER_ADMIN });
    if (dto.imageUrl && dto.imageUrl !== before.imageUrl) await this.deleteImage(before.imageUrl);
    return updated;
  }

  async deleteBanner(id: string): Promise<void> {
    try {
      const gone = await this.prisma.banner.delete({ where: { id }, select: { imageUrl: true } });
      await this.deleteImage(gone.imageUrl);
    } catch (err) {
      if (isMissing(err)) throw new AppException(404, 'BANNER_NOT_FOUND', 'Banner not found');
      throw err;
    }
  }

  reorderBanners(ids: string[]) {
    return this.reorder('banner', ids).then(() => this.listAdminBanners());
  }

  // ───────── Featured collections ─────────

  listPublicCollections() {
    return this.cache.getOrSet(CacheNS.CONTENT, 'collections', 300, async () => ({
      value: await this.prisma.featuredCollection.findMany({
        where: { isActive: true }, orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }], take: MAX_ITEMS,
        select: { slug: true, title: true, description: true, imageUrl: true, category: { select: { slug: true, name: true } } },
      }),
    }));
  }

  listAdminCollections() {
    return this.prisma.featuredCollection.findMany({ orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }], take: MAX_ITEMS, select: COLLECTION_ADMIN });
  }

  async createCollection(dto: CreateCollectionDto) {
    const slug = dto.slug ?? slugify(dto.title);
    if (!slug) throw new AppException(400, 'SLUG_REQUIRED', 'Provide a latin slug for this collection');
    if (dto.imageUrl) this.assertOurImage(dto.imageUrl);
    await this.assertCategory(dto.categoryId);
    const max = await this.prisma.featuredCollection.aggregate({ _max: { displayOrder: true } });
    try {
      return await this.prisma.featuredCollection.create({
        data: { ...dto, slug, displayOrder: (max._max.displayOrder ?? -1) + 1 }, select: COLLECTION_ADMIN,
      });
    } catch (err) {
      if (isUnique(err)) throw new AppException(409, 'COLLECTION_EXISTS', 'A collection with this slug already exists');
      throw err;
    }
  }

  async updateCollection(id: string, dto: UpdateCollectionDto) {
    if (dto.imageUrl) this.assertOurImage(dto.imageUrl);
    await this.assertCategory(dto.categoryId);
    const before = await this.prisma.featuredCollection.findUnique({ where: { id }, select: { imageUrl: true } });
    if (!before) throw new AppException(404, 'COLLECTION_NOT_FOUND', 'Collection not found');
    try {
      const updated = await this.prisma.featuredCollection.update({ where: { id }, data: dto, select: COLLECTION_ADMIN });
      if (dto.imageUrl && dto.imageUrl !== before.imageUrl) await this.deleteImage(before.imageUrl);
      return updated;
    } catch (err) {
      if (isUnique(err)) throw new AppException(409, 'COLLECTION_EXISTS', 'A collection with this slug already exists');
      throw err;
    }
  }

  async deleteCollection(id: string): Promise<void> {
    try {
      const gone = await this.prisma.featuredCollection.delete({ where: { id }, select: { imageUrl: true } });
      await this.deleteImage(gone.imageUrl);
    } catch (err) {
      if (isMissing(err)) throw new AppException(404, 'COLLECTION_NOT_FOUND', 'Collection not found');
      throw err;
    }
  }

  reorderCollections(ids: string[]) {
    return this.reorder('collection', ids).then(() => this.listAdminCollections());
  }

  // ───────── Shared ─────────

  private async assertCategory(categoryId?: string): Promise<void> {
    if (!categoryId) return;
    const c = await this.prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
    if (!c) throw new AppException(400, 'INVALID_CATEGORY', 'Category does not exist');
  }

  /** The submitted list must contain every item exactly once. */
  private async reorder(kind: 'banner' | 'collection', ids: string[]): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = kind === 'banner' ? await tx.banner.findMany({ select: { id: true } }) : await tx.featuredCollection.findMany({ select: { id: true } });
      const same = existing.length === ids.length && existing.every((e) => ids.includes(e.id));
      if (!same) throw new AppException(400, 'INVALID_ORDER', 'ids must list every item exactly once');
      await Promise.all(
        ids.map((id, i) =>
          kind === 'banner' ? tx.banner.update({ where: { id }, data: { displayOrder: i } }) : tx.featuredCollection.update({ where: { id }, data: { displayOrder: i } }),
        ),
      );
    });
  }
}
