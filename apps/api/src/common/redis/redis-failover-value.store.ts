import { Injectable } from '@nestjs/common';
import { BoundedTtlMap } from './bounded-ttl-map';
import { RedisConnectionProvider } from './redis-connection.provider';
import { REDIS_FAILOVER_CACHE_MAX_ENTRIES } from './redis-failover.constant';
import { RedisFailoverService } from './redis-failover.service';

/**
 * Short-lived values written by one request and read or spent by a later one
 * (MFA challenges, MCP connect codes, channel restore snapshots). Redis
 * first; while Redis is failing they live in this instance's memory. Reads
 * check memory too when Redis has nothing, so a value written during an
 * outage still works once Redis is back.
 */
@Injectable()
export class RedisFailoverValueStore {
    private readonly memory = new BoundedTtlMap<string>(
        REDIS_FAILOVER_CACHE_MAX_ENTRIES
    );

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {}

    async set(key: string, value: string, ttlMs: number): Promise<void> {
        await this.failover.run(
            async () => {
                await this.redis.client.set(key, value, 'PX', ttlMs);
            },
            () => this.memory.set(key, value, ttlMs)
        );
    }

    async get(key: string): Promise<string | null> {
        const value = await this.failover.run(
            () => this.redis.client.get(key),
            () => null
        );
        return value ?? this.memory.get(key) ?? null;
    }

    /** Reads and deletes: of concurrent callers on Redis only one gets it. */
    async take(key: string): Promise<string | null> {
        const value = await this.failover.run(
            () => this.redis.client.getdel(key),
            () => null
        );
        const inMemory = this.memory.get(key) ?? null;
        this.memory.delete(key);
        return value ?? inMemory;
    }

    async delete(key: string): Promise<void> {
        this.memory.delete(key);
        await this.failover.run(
            async () => {
                await this.redis.client.del(key);
            },
            () => undefined
        );
    }
}
