import KeyvRedis from '@keyv/redis';
import { EventEmitter } from 'node:events';
import { BoundedTtlMap } from './bounded-ttl-map';
import { REDIS_FAILOVER_CACHE_MAX_ENTRIES } from './redis-failover.constant';
import { RedisFailoverService } from './redis-failover.service';

/**
 * The cache-manager store: KeyvRedis through RedisFailoverService, with an
 * in-process map as the fallback. Keyv sets its namespace on this store and
 * it is passed straight to KeyvRedis, so Redis keys are the same as before.
 *
 * KeyvRedis must throw (`throwErrors`): by default it swallows a failed
 * command and returns undefined, which reads as "not cached", and for the
 * login session as "logged out".
 */
export class RedisFailoverCacheStore extends EventEmitter {
    readonly opts = {};
    private readonly memory = new BoundedTtlMap<string>(
        REDIS_FAILOVER_CACHE_MAX_ENTRIES
    );

    constructor(
        private readonly redis: KeyvRedis<unknown>,
        private readonly failover: RedisFailoverService
    ) {
        super();
    }

    get namespace(): string | undefined {
        return this.redis.namespace;
    }

    set namespace(value: string | undefined) {
        this.redis.namespace = value;
    }

    get(key: string): Promise<string | undefined> {
        return this.failover.run(
            () => this.redis.get(key),
            () => this.memory.get(key)
        );
    }

    // Keyv hands every store its value already serialized to a string.
    async set(key: string, value: string, ttl?: number): Promise<void> {
        await this.failover.run(
            async () => {
                await this.redis.set(key, value, ttl);
            },
            () => this.memory.set(key, value, ttl)
        );
    }

    async delete(key: string): Promise<boolean> {
        const inMemory = this.memory.delete(key);
        const inRedis = await this.failover.run(
            () => this.redis.delete(key),
            () => false
        );
        return inMemory || inRedis;
    }

    async clear(): Promise<void> {
        this.memory.clear();
        await this.failover.run(
            () => this.redis.clear(),
            () => undefined
        );
    }

    async disconnect(): Promise<void> {
        await this.redis.disconnect();
    }
}
