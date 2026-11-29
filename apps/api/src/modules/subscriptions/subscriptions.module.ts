import { Module } from '@nestjs/common';
import { SubscriptionSyncService } from './subscription-sync.service';
import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';

@Module({
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, SubscriptionSyncService],
  exports: [SubscriptionsService, SubscriptionSyncService],
})
export class SubscriptionsModule {}
