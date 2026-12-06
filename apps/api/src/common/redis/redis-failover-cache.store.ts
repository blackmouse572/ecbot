import KeyvRedis from '@keyv/redis';
import { EventEmitter } from 'node:events';
import { BoundedTtlMap } from './bounded-ttl-map';
import { REDIS_FAILOVER_MEMORY_MAX_ENTRIES } from './redis-failover.constant';
import { RedisFailoverService } from './redis-failover.service';

/**
 * The cache-manager store: KeyvRedis through RedisFailoverService, with an
 * in-process map as the fallback. Keyv sets its namespace on this store and
 * it is passed straight to KeyvRedis, so Redis keys are the same as before.
 *
 * KeyvRedis must throw (`throwErrors`): by default it swallows a failed
 * command and returns undefined, which reads as "not cached", and for the
 * login session as "logged out". Its `error` events are forwarded, so Keyv
 * still sees them.
 *
 * Writes and deletes made on the fallback are replayed into Redis once it is
 * back: a login during the outage stays valid, a logout stays logged out.
 */
export class RedisFailoverCacheStore extends EventEmitter {
    readonly opts = {};
    private readonly memory = new BoundedTtlMap<string>(
        REDIS_FAILOVER_MEMORY_MAX_ENTRIES
    );

    constructor(
        private readonly redis: KeyvRedis<unknown>,
        private readonly failover: RedisFailoverService
    ) {
        super();
        redis.on('error', (error: unknown) => {
            // Node's EventEmitter throws an unheard `error`.
            if (this.listenerCount('error') > 0) this.emit('error', error);
        });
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
        const expiresAt = ttl ? Date.now() + ttl : undefined;
        await this.failover.run(
            async () => {
                await this.redis.set(key, value, ttl);
            },
            () => this.memory.set(key, value, ttl),
            async () => {
                const left = expiresAt ? expiresAt - Date.now() : undefined;
                if (left !== undefined && left <= 0) return;
                await this.redis.set(key, value, left);
            }
        );
    }

    async delete(key: string): Promise<boolean> {
        const inMemory = this.memory.delete(key);
        const inRedis = await this.failover.run(
            () => this.redis.delete(key),
            () => false,
            () => this.redis.delete(key)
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
