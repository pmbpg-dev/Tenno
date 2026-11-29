import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AdminController } from './admin.controller';
import { AdminDirectoryService } from './admin-directory.service';
import { AdminSellersService } from './admin-sellers.service';

@Module({
  imports: [SubscriptionsModule],
  controllers: [AdminController],
  providers: [AdminSellersService, AdminDirectoryService],
})
export class AdminModule {}
