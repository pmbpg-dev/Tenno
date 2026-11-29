import {
  Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { AuthUser } from '../../common/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { CacheNS } from '../cache/cache.service';
import { InvalidateCache } from '../cache/invalidate-cache';
import { imageUploadOptions, requireFile } from '../uploads/upload.constants';
import {
  AdjustStockDto, CreateProductDto, MyProductsQueryDto, PublicProductsQueryDto, ReorderImagesDto,
  UpdateProductDto, UpdateVariantDto, VariantInputDto,
} from './dto/product.dto';
import { ProductImagesService } from './product-images.service';
import { ProductsService } from './products.service';
import { PublicProductsService } from './public-products.service';

/**
 * Seller product management. Handlers take the product id from the URL but the OWNER only from the token;
 * the service verifies the product belongs to the caller's shop before touching anything.
 */
@ApiTags('seller-products')
@ApiBearerAuth()
@Roles(Role.SELLER)
@Controller({ path: 'seller/products', version: '1' })
export class SellerProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly images: ProductImagesService,
  ) {}

  @InvalidateCache(CacheNS.SUGGEST)
  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateProductDto) {
    return this.products.create(u.id, dto);
  }

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: MyProductsQueryDto) {
    return this.products.listMine(u.id, q);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.products.getMine(u.id, id);
  }

  @InvalidateCache(CacheNS.SUGGEST)
  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.products.update(u.id, id, dto);
  }

  @InvalidateCache(CacheNS.SUGGEST)
  @HttpCode(204) @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.products.remove(u.id, id);
  }

  @Post(':id/variants')
  addVariant(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: VariantInputDto) {
    return this.products.addVariant(u.id, id, dto);
  }

  @Patch(':id/variants/:variantId')
  updateVariant(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('variantId') vid: string, @Body() dto: UpdateVariantDto) {
    return this.products.updateVariant(u.id, id, vid, dto);
  }

  @HttpCode(204) @Delete(':id/variants/:variantId')
  removeVariant(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('variantId') vid: string) {
    return this.products.removeVariant(u.id, id, vid);
  }

  @HttpCode(200) @Post(':id/variants/:variantId/adjust-stock')
  adjustStock(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('variantId') vid: string, @Body() dto: AdjustStockDto) {
    return this.products.adjustStock(u.id, id, vid, dto);
  }

  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post(':id/images')
  @UseInterceptors(FileInterceptor('file', imageUploadOptions))
  addImage(@CurrentUser() u: AuthUser, @Param('id') id: string, @UploadedFile() file?: Express.Multer.File) {
    return this.images.add(u.id, id, requireFile(file));
  }

  @Put(':id/images/order')
  reorderImages(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() dto: ReorderImagesDto) {
    return this.images.reorder(u.id, id, dto.imageIds);
  }

  @HttpCode(204) @Delete(':id/images/:imageId')
  removeImage(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('imageId') imageId: string) {
    return this.images.remove(u.id, id, imageId);
  }
}

/** Public catalogue. Every query goes through publicProductWhere (the single visibility rule). */
@ApiTags('products')
@Controller({ version: '1' })
export class PublicProductsController {
  constructor(private readonly products: PublicProductsService) {}

  @Public() @Get('products')
  list(@Query() q: PublicProductsQueryDto) {
    return this.products.list(q);
  }

  @Public() @Get('shops/:slug/products')
  byShop(@Param('slug') slug: string, @Query() q: PublicProductsQueryDto) {
    return this.products.listByShop(slug, q);
  }

  @Public() @Get('shops/:slug/products/:productSlug')
  detail(@Param('slug') slug: string, @Param('productSlug') productSlug: string) {
    return this.products.detail(slug, productSlug);
  }
}
