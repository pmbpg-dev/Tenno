import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { AppException } from '../../common/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { SellerAccessService } from '../shops/seller-access.service';
import { ImageProcessorService } from '../uploads/image-processor.service';
import { StorageService } from '../uploads/storage.service';
import { MAX_IMAGES_PER_PRODUCT, TX_OPTIONS } from './products.constants';
import { ProductsService } from './products.service';

@Injectable()
export class ProductImagesService {
  private readonly logger = new Logger(ProductImagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: SellerAccessService,
    private readonly products: ProductsService,
    private readonly processor: ImageProcessorService,
    private readonly storage: StorageService,
  ) {}

  async add(userId: string, productId: string, file: Express.Multer.File) {
    await this.access.assertMayEdit(userId);
    const product = await this.products.assertOwned(userId, productId);

    // Cheap pre-check so we do not process/upload a file we would reject; the real check is repeated under lock below.
    if ((await this.prisma.productImage.count({ where: { productId } })) >= MAX_IMAGES_PER_PRODUCT) this.tooMany();

    const processed = await this.processor.process(file.buffer, 'PRODUCT');
    const key = `products/${product.shopId}/${productId}/${randomUUID()}.webp`;
    const imageUrl = await this.storage.put(key, processed.buffer, 'image/webp');

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
        const agg = await tx.productImage.aggregate({ where: { productId }, _count: true, _max: { displayOrder: true } });
        if (agg._count >= MAX_IMAGES_PER_PRODUCT) this.tooMany();
        return tx.productImage.create({
          data: { productId, imageUrl, displayOrder: (agg._max.displayOrder ?? -1) + 1 },
          select: { id: true, imageUrl: true, displayOrder: true },
        });
      }, TX_OPTIONS);
    } catch (err) {
      await this.storage.delete(key).catch(() => undefined); // never leave an uploaded file without a database row
      throw err;
    }
  }

  async remove(userId: string, productId: string, imageId: string): Promise<void> {
    await this.access.assertMayEdit(userId);
    await this.products.assertOwned(userId, productId);
    const image = await this.prisma.productImage.findFirst({ where: { id: imageId, productId } });
    if (!image) throw new AppException(404, 'IMAGE_NOT_FOUND', 'Image not found');
    await this.prisma.productImage.delete({ where: { id: image.id } });
    const key = this.storage.keyFromUrl(image.imageUrl);
    if (key) await this.storage.delete(key).catch((e: unknown) => this.logger.warn(`Image cleanup failed: ${String(e)}`));
  }

  /** The submitted list must be exactly the product's current images, in the desired order. */
  async reorder(userId: string, productId: string, imageIds: string[]) {
    await this.access.assertMayEdit(userId);
    await this.products.assertOwned(userId, productId);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} FOR UPDATE`;
      const existing = await tx.productImage.findMany({ where: { productId }, select: { id: true } });
      const same = existing.length === imageIds.length && existing.every((e) => imageIds.includes(e.id));
      if (!same) throw new AppException(400, 'INVALID_IMAGE_ORDER', 'imageIds must list every image of this product exactly once');
      await Promise.all(imageIds.map((id, i) => tx.productImage.update({ where: { id }, data: { displayOrder: i } })));
      return tx.productImage.findMany({
        where: { productId }, orderBy: { displayOrder: 'asc' }, select: { id: true, imageUrl: true, displayOrder: true },
      });
    }, TX_OPTIONS);
  }

  private tooMany(): never {
    throw new AppException(409, 'IMAGE_LIMIT_REACHED', `A product can have at most ${MAX_IMAGES_PER_PRODUCT} images`);
  }
}
