import { Logger } from '@nestjs/common';
import { ThrottlerStorage } from '@nestjs/throttler';
import type Redis from 'ioredis';

interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

// Atomic fixed-window counter: INCR and set the expiry on first hit, return hits and remaining ms.
const SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {hits, redis.call('PTTL', KEYS[1])}`;

/**
 * Shared rate-limit counters, so limits hold across several API instances. If Redis is unreachable we FAIL OPEN
 * (allow the request and log), because refusing all traffic over a cache outage is the worse failure.
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);

  constructor(private readonly client: Redis) {}

  async increment(key: string, ttl: number, limit: number, _blockDuration: number, throttlerName: string): Promise<ThrottlerStorageRecord> {
    try {
      const [hits, pttl] = (await this.client.eval(SCRIPT, 1, `tenno:rl:${throttlerName}:${key}`, ttl)) as [number, number];
      const secondsLeft = Math.max(1, Math.ceil(pttl / 1000));
      const blocked = hits > limit;
      return { totalHits: hits, timeToExpire: secondsLeft, isBlocked: blocked, timeToBlockExpire: blocked ? secondsLeft : 0 };
    } catch (err) {
      this.logger.warn(`Rate-limit store unavailable, allowing request: ${String(err)}`);
      return { totalHits: 0, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 };
    }
  }
}
