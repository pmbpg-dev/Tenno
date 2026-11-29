import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';
import { clipTtlSeconds } from './cache.ttl';

/** Every cached thing belongs to one namespace, and a namespace can be invalidated in one O(1) call. */
export const CacheNS = {
  CATEGORIES: 'categories',
  SHOPS: 'shops',
  SUGGEST: 'suggest',
  CONTENT: 'content', // banners and featured collections
} as const;
export type CacheNamespace = (typeof CacheNS)[keyof typeof CacheNS];

/** Events that change what the public sees of stores. */
export const SHOP_CHANGED: CacheNamespace[] = [CacheNS.SHOPS, CacheNS.SUGGEST];

export interface Loaded<T> {
  value: T;
  /** Earliest moment this data could silently become wrong (e.g. soonest subscription expiry shown). */
  validUntil?: Date;
}

/**
 * Redis cache for PUBLIC data only. Never use it for anything user-specific or for seller/admin data.
 *
 * - Every entry has a TTL (nothing is cached forever) that is clipped to `validUntil`.
 * - Invalidation bumps the namespace version, so old entries become unreachable immediately, with no key scanning
 *   and no race where a slow loader re-caches stale data under the new version.
 * - Without Redis (or if Redis fails) it silently falls back to loading from the database.
 */
@Injectable()
export class CacheService {
  private readonly logger = new Logger(CacheService.name);
  private readonly inflight = new Map<string, Promise<unknown>>();

  constructor(private readonly redis: RedisService) {}

  async getOrSet<T>(ns: CacheNamespace, key: string, maxTtlSeconds: number, loader: () => Promise<Loaded<T>>): Promise<T> {
    const client = this.redis.client;
    if (!client) return (await loader()).value;

    let fullKey: string;
    try {
      const version = (await client.get(this.versionKey(ns))) ?? '0';
      fullKey = `tenno:cache:${ns}:${version}:${key}`;
      const hit = await client.get(fullKey);
      if (hit !== null) return JSON.parse(hit) as T;
    } catch (err) {
      this.logger.warn(`Cache read failed, using database: ${String(err)}`);
      return (await loader()).value;
    }

    const pending = this.inflight.get(fullKey); // concurrent identical requests share one database query
    if (pending) return pending as Promise<T>;

    const task = (async () => {
      const { value, validUntil } = await loader();
      const ttl = clipTtlSeconds(maxTtlSeconds, validUntil, new Date());
      if (ttl > 0) {
        await client.set(fullKey, JSON.stringify(value), 'EX', ttl).catch((e: unknown) =>
          this.logger.warn(`Cache write failed: ${String(e)}`),
        );
      }
      return value;
    })().finally(() => this.inflight.delete(fullKey));

    this.inflight.set(fullKey, task);
    return task;
  }

  async invalidate(...namespaces: CacheNamespace[]): Promise<void> {
    const client = this.redis.client;
    if (!client || namespaces.length === 0) return;
    try {
      await Promise.all([...new Set(namespaces)].map((ns) => client.incr(this.versionKey(ns))));
    } catch (err) {
      this.logger.error(`Cache invalidation FAILED for ${namespaces.join(',')}: ${String(err)}`);
    }
  }

  private versionKey(ns: CacheNamespace): string {
    return `tenno:cache:${ns}:version`;
  }
}
