import { Module } from '@nestjs/common';
import { ShopsModule } from '../shops/shops.module';
import { UploadsModule } from '../uploads/uploads.module';
import { ProductImagesService } from './product-images.service';
import { ProductsService } from './products.service';
import { PublicProductsController, SellerProductsController } from './products.controller';
import { PublicProductsService } from './public-products.service';

@Module({
  imports: [ShopsModule, UploadsModule],
  controllers: [SellerProductsController, PublicProductsController],
  providers: [ProductsService, ProductImagesService, PublicProductsService],
  exports: [ProductsService],
})
export class ProductsModule {}
