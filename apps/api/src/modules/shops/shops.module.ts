import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import { SellerAccessService } from './seller-access.service';
import { SellerShopController, ShopsController } from './shops.controller';
import { ShopsService } from './shops.service';

@Module({
  imports: [UploadsModule],
  controllers: [ShopsController, SellerShopController],
  providers: [ShopsService, SellerAccessService],
  exports: [ShopsService, SellerAccessService],
})
export class ShopsModule {}
