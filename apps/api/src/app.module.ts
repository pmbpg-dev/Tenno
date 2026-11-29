import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { getEnv } from './config/env';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ContentModule } from './modules/content/content.module';
import { FavoritesModule } from './modules/favorites/favorites.module';
import { HealthModule } from './modules/health/health.module';
import { ProductsModule } from './modules/products/products.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SavedShopsModule } from './modules/saved-shops/saved-shops.module';
import { SearchModule } from './modules/search/search.module';
import { SellerDashboardModule } from './modules/seller-dashboard/seller-dashboard.module';
import { ShopsModule } from './modules/shops/shops.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { PrismaModule } from './prisma/prisma.module';
import { CacheModule } from './modules/cache/cache.module';
import { RedisModule } from './redis/redis.module';
import { RedisService } from './redis/redis.service';
import { RedisThrottlerStorage } from './common/redis-throttler.storage';

@Module({
  imports: [
    // Counters live in Redis when configured (shared by all instances), otherwise in memory.
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        throttlers: [{ ttl: 60_000, limit: 120 }],
        skipIf: () => getEnv().RATE_LIMIT_DISABLED,
        ...(redis.client ? { storage: new RedisThrottlerStorage(redis.client) } : {}),
      }),
    }),
    JwtModule.register({ global: true }),
    PrismaModule,
    RedisModule,
    CacheModule,
    AuthModule,
    HealthModule,
    SubscriptionsModule,
    ShopsModule,
    ProductsModule,
    CategoriesModule,
    SearchModule,
    FavoritesModule,
    SavedShopsModule,
    AnalyticsModule,
    ReportsModule,
    ContentModule,
    SellerDashboardModule,
    AdminModule,
  ],
  providers: [
    // Guard order matters: rate limit -> authenticate -> authorise by role.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    },
  ],
})
export class AppModule {}
