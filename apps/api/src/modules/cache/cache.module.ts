import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CacheService } from './cache.service';
import { CacheInvalidationInterceptor } from './invalidate-cache';

@Global()
@Module({
  providers: [CacheService, { provide: APP_INTERCEPTOR, useClass: CacheInvalidationInterceptor }],
  exports: [CacheService],
})
export class CacheModule {}
