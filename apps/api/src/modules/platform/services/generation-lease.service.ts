import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import {
    GENERATION_LEASE_KEY_PREFIX,
    GENERATION_LEASE_TTL_SECONDS,
} from '../constants/generation-lease.constant';

// Bounds worst-case memory while Redis is failing — a conversation that goes quiet
// would otherwise leave its epoch entry in `inMemoryEpochs` forever.
const IN_MEMORY_SWEEP_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Per-conversation generation lease. Backed by an atomic Redis counter
 * (on the shared RedisConnectionProvider client), or an in-process Map while
 * Redis is failing (RedisFailoverService). The Map is per instance: two quick
 * messages handled on different instances could both get a reply.
 * `bump` is called on every inbound message; a reply generation captures
 * `current` at its start and re-checks it — if it has moved, a newer message
 * arrived and the generation is superseded (abort + discard rather than send
 * a stale reply).
 */
@Injectable()
export class GenerationLeaseService implements OnModuleDestroy {
    private readonly inMemoryEpochs = new Map<
        string,
        { epoch: number; expiresAt: number }
    >();
    private readonly sweepTimer: NodeJS.Timeout;

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {
        this.sweepTimer = setInterval(
            () => this.sweepExpiredEpochs(),
            IN_MEMORY_SWEEP_INTERVAL_MS
        ).unref();
    }

    onModuleDestroy(): void {
        clearInterval(this.sweepTimer);
    }

    private sweepExpiredEpochs(): void {
        const now = Date.now();
        for (const [key, value] of this.inMemoryEpochs) {
            if (value.expiresAt <= now) this.inMemoryEpochs.delete(key);
        }
    }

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
                return epoch;
            },
            () => this.bumpInMemory(conversationId)
        );
    }

    /** Current epoch (0 if none yet). */
    current(conversationId: string): Promise<number> {
        return this.failover.run(
            async () => {
                const raw = await this.redis.client.get(
                    this.key(conversationId)
                );
                return raw ? Number(raw) : 0;
            },
            () => this.currentInMemory(conversationId)
        );
    }

    /** True while `epoch` is still the newest — i.e. no newer message arrived. */
    async isCurrent(conversationId: string, epoch: number): Promise<boolean> {
        return (await this.current(conversationId)) === epoch;
    }

    private bumpInMemory(conversationId: string): number {
        const now = Date.now();
        const existing = this.inMemoryEpochs.get(conversationId);
        const epoch =
            existing && existing.expiresAt > now ? existing.epoch + 1 : 1;
        this.inMemoryEpochs.set(conversationId, {
            epoch,
            expiresAt: now + GENERATION_LEASE_TTL_SECONDS * 1000,
        });
        return epoch;
    }

    private currentInMemory(conversationId: string): number {
        const existing = this.inMemoryEpochs.get(conversationId);
        if (!existing || existing.expiresAt <= Date.now()) return 0;
        return existing.epoch;
    }
}
