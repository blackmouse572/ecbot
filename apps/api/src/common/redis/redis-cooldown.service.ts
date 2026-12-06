import { Injectable } from '@nestjs/common';
import { BoundedTtlMap } from './bounded-ttl-map';
import { RedisConnectionProvider } from './redis-connection.provider';
import { REDIS_FAILOVER_MEMORY_MAX_ENTRIES } from './redis-failover.constant';
import { RedisFailoverService } from './redis-failover.service';

const KEY_PREFIX = 'cooldown';

/**
 * One action per key per window, counted in Redis so every pod sees it (the
 * global `@Throttle` guard counts per pod and per IP). While Redis is failing
 * the cooldown is kept in this instance's memory, so it still holds for
 * repeat requests that land on the same pod, and is replayed into Redis once
 * it is back.
 */
@Injectable()
export class RedisCooldownService {
    private readonly memory = new BoundedTtlMap<true>(
        REDIS_FAILOVER_MEMORY_MAX_ENTRIES
    );

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {}

    /** Starts a cooldown on `key`. False while one is already running. */
    start(key: string, seconds: number): Promise<boolean> {
        const redisKey = `${KEY_PREFIX}:${key}`;
        const expiresAt = Date.now() + seconds * 1000;
        return this.failover.run(
            async () =>
                (await this.redis.client.set(
                    redisKey,
                    '1',
                    'EX',
                    seconds,
                    'NX'
                )) === 'OK',
            () => {
                if (this.memory.get(redisKey)) return false;
                this.memory.set(redisKey, true, seconds * 1000);
                return true;
            },
            async () => {
                const left = expiresAt - Date.now();
                if (left <= 0 || !this.memory.get(redisKey)) return;
                await this.redis.client.set(redisKey, '1', 'PX', left, 'NX');
            }
        );
    }

    /** Ends a cooldown early, for an action that started one but failed. */
    async release(key: string): Promise<void> {
        const redisKey = `${KEY_PREFIX}:${key}`;
        this.memory.delete(redisKey);
        await this.failover.run(
            async () => {
                await this.redis.client.del(redisKey);
            },
            () => undefined,
            () => this.redis.client.del(redisKey)
        );
    }
}
