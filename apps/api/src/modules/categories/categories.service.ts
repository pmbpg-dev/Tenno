import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppException } from '../../common/app.exception';
import { slugify } from '../../common/utils/slug';
import { PrismaService } from '../../prisma/prisma.service';
import { CacheNS, CacheService } from '../cache/cache.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

const MAX_CATEGORIES = 200; // categories are curated by admins; this is a hard safety bound, not a page size
const PUBLIC_ORDER: Prisma.CategoryOrderByWithRelationInput[] = [{ displayOrder: 'asc' }, { name: 'asc' }];

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  /** Active categories only. Cached for 5 minutes and invalidated the moment an admin changes any category. */
  listPublic() {
    return this.cache.getOrSet(CacheNS.CATEGORIES, 'public', 300, async () => ({
      value: await this.prisma.category.findMany({
        where: { isActive: true }, orderBy: PUBLIC_ORDER, take: MAX_CATEGORIES, select: { id: true, name: true, slug: true },
      }),
    }));
  }

  listAdmin() {
    return this.prisma.category.findMany({
      orderBy: PUBLIC_ORDER, take: MAX_CATEGORIES,
      select: { id: true, name: true, slug: true, displayOrder: true, isActive: true, _count: { select: { products: true } } },
    });
  }

  async create(dto: CreateCategoryDto) {
    const slug = dto.slug ?? slugify(dto.name);
    if (!slug) throw new AppException(400, 'SLUG_REQUIRED', 'Provide a latin slug for this category name');
    const max = await this.prisma.category.aggregate({ _max: { displayOrder: true } });
    try {
      return await this.prisma.category.create({
        data: { name: dto.name, slug, isActive: dto.isActive ?? true, displayOrder: (max._max.displayOrder ?? -1) + 1 },
        select: { id: true, name: true, slug: true, displayOrder: true, isActive: true },
      });
    } catch (err) {
      if (isUnique(err)) throw new AppException(409, 'CATEGORY_EXISTS', 'A category with this name or slug already exists');
      throw err;
    }
  }

  async update(id: string, dto: UpdateCategoryDto) {
    try {
      return await this.prisma.category.update({
        where: { id }, data: { name: dto.name, slug: dto.slug, isActive: dto.isActive },
        select: { id: true, name: true, slug: true, displayOrder: true, isActive: true },
      });
    } catch (err) {
      if (isUnique(err)) throw new AppException(409, 'CATEGORY_EXISTS', 'A category with this name or slug already exists');
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new AppException(404, 'CATEGORY_NOT_FOUND', 'Category not found');
      }
      throw err;
    }
  }

  /** Categories that still have products cannot be deleted (disable them instead), so no product is ever orphaned. */
  async remove(id: string): Promise<void> {
    const category = await this.prisma.category.findUnique({ where: { id }, select: { _count: { select: { products: true } } } });
    if (!category) throw new AppException(404, 'CATEGORY_NOT_FOUND', 'Category not found');
    if (category._count.products > 0) {
      throw new AppException(409, 'CATEGORY_IN_USE', 'This category has products. Disable it instead of deleting it.', {
        productCount: category._count.products,
      });
    }
    try {
      await this.prisma.category.delete({ where: { id } });
    } catch (err) {
      // A product was attached between the check and the delete: the database foreign key still protects us.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
        throw new AppException(409, 'CATEGORY_IN_USE', 'This category has products. Disable it instead of deleting it.');
      }
      throw err;
    }
  }

  /** The submitted list must contain every category exactly once. */
  async reorder(ids: string[]) {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.category.findMany({ select: { id: true } });
      const same = existing.length === ids.length && existing.every((c) => ids.includes(c.id));
      if (!same) throw new AppException(400, 'INVALID_ORDER', 'ids must list every category exactly once');
      await Promise.all(ids.map((id, i) => tx.category.update({ where: { id }, data: { displayOrder: i } })));
    });
    return this.listAdmin();
  }
}
