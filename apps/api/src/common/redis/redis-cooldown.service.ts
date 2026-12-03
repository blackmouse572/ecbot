import { Inject, Injectable } from '@nestjs/common';
import { REDIS_AVAILABLE } from './redis-availability.provider';
import { RedisConnectionProvider } from './redis-connection.provider';

const KEY_PREFIX = 'cooldown';

/**
 * One action per key per window, counted in Redis so every pod sees it (the
 * global `@Throttle` guard counts per pod and per IP). Fails open: when Redis
 * is down the action goes through and the IP throttle is the only limit.
 */
@Injectable()
export class RedisCooldownService {
    constructor(
        private readonly redis: RedisConnectionProvider,
        @Inject(REDIS_AVAILABLE) private readonly redisAvailable: boolean
    ) {}

    /** Starts a cooldown on `key`. False while one is already running. */
    async start(key: string, seconds: number): Promise<boolean> {
        if (!this.redisAvailable) return true;

        try {
            const result = await this.redis.client.set(
                `${KEY_PREFIX}:${key}`,
                '1',
                'EX',
                seconds,
                'NX'
            );
            return result === 'OK';
        } catch {
            return true;
        }
    }

    /** Ends a cooldown early, for an action that started one but failed. */
    async release(key: string): Promise<void> {
        if (!this.redisAvailable) return;

        try {
            await this.redis.client.del(`${KEY_PREFIX}:${key}`);
        } catch {
            // Fail open like start(): the cooldown just runs out on its own.
        }
    }
}
