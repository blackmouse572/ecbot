import { BoundedTtlMap } from '@app/common/redis/bounded-ttl-map';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { REDIS_FAILOVER_MEMORY_MAX_ENTRIES } from '@app/common/redis/redis-failover.constant';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { Injectable } from '@nestjs/common';
import {
    GENERATION_LEASE_KEY_PREFIX,
    GENERATION_LEASE_TTL_SECONDS,
} from '../constants/generation-lease.constant';

/**
 * Per-conversation generation lease. Backed by an atomic Redis counter
 * (on the shared RedisConnectionProvider client), or this instance's memory
 * while Redis is failing (RedisFailoverService).
 * `bump` is called on every inbound message; a reply generation captures
 * `current` at its start and re-checks it — if it has moved, a newer message
 * arrived and the generation is superseded (abort + discard rather than send
 * a stale reply).
 *
 * Memory epochs are negative, so `isCurrent` knows which side of an outage
 * an epoch came from and never compares a memory epoch with a Redis one:
 * - a memory epoch stays current until a newer bump, in memory or in Redis
 *   (a Redis bump drops the conversation's memory entry);
 * - a Redis epoch checked while Redis fails stays current unless a newer
 *   message was bumped in memory.
 * Memory is per instance: two quick messages handled on different instances
 * during an outage could both get a reply.
 */
@Injectable()
export class GenerationLeaseService {
    private readonly inMemoryEpochs = new BoundedTtlMap<number>(
        REDIS_FAILOVER_MEMORY_MAX_ENTRIES
    );

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {}

    private key(conversationId: string): string {
        return `${GENERATION_LEASE_KEY_PREFIX}:${conversationId}`;
    }

    /** Advance the epoch (new inbound message). Returns the new epoch. */
    bump(conversationId: string): Promise<number> {
        return this.failover.run(
            async () => {
                const client = this.redis.client;
                const epoch = await client.incr(this.key(conversationId));
                await client.expire(
                    this.key(conversationId),
                    GENERATION_LEASE_TTL_SECONDS
                );
                this.inMemoryEpochs.delete(conversationId);
                return epoch;
            },
            () => this.bumpInMemory(conversationId)
        );
    }

    /** Current epoch (0 if none yet; negative when it came from memory). */
    current(conversationId: string): Promise<number> {
        return this.failover.run(
            () => this.currentInRedis(conversationId),
            () => this.inMemoryEpochs.get(conversationId) ?? 0
        );
    }

    /** True while `epoch` is still the newest — i.e. no newer message arrived. */
    async isCurrent(conversationId: string, epoch: number): Promise<boolean> {
        const inMemory = this.inMemoryEpochs.get(conversationId);
        if (epoch < 0) return inMemory === epoch;

        return this.failover.run(
            async () => (await this.currentInRedis(conversationId)) === epoch,
            () => inMemory === undefined
        );
    }

    private async currentInRedis(conversationId: string): Promise<number> {
        const raw = await this.redis.client.get(this.key(conversationId));
        return raw ? Number(raw) : 0;
    }

    private bumpInMemory(conversationId: string): number {
        const epoch = (this.inMemoryEpochs.get(conversationId) ?? 0) - 1;
        this.inMemoryEpochs.set(
            conversationId,
            epoch,
            GENERATION_LEASE_TTL_SECONDS * 1000
        );
        return epoch;
    }
}
