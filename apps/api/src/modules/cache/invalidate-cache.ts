import { CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { mergeMap, Observable } from 'rxjs';
import { CacheNamespace, CacheService } from './cache.service';

const KEY = 'invalidateCacheNamespaces';

/**
 * Put on any handler that changes public data. After the handler finishes SUCCESSFULLY (so after its database
 * transaction has committed) the listed namespaces are invalidated, before the response is sent. A failed request
 * invalidates nothing.
 */
export const InvalidateCache = (...namespaces: CacheNamespace[]) => SetMetadata(KEY, namespaces);

@Injectable()
export class CacheInvalidationInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly cache: CacheService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const namespaces = this.reflector.getAllAndOverride<CacheNamespace[] | undefined>(KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!namespaces?.length) return next.handle();
    return next.handle().pipe(
      mergeMap(async (value: unknown) => {
        await this.cache.invalidate(...namespaces);
        return value;
      }),
    );
  }
}
