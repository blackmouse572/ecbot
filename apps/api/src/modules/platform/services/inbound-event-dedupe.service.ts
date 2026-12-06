import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import {
    INBOUND_EVENT_DEDUPE_KEY_PREFIX,
    INBOUND_EVENT_DEDUPE_TTL_SECONDS,
    INBOUND_EVENT_ENQUEUED_KEY_PREFIX,
} from '../constants/inbound-event-dedupe.constant';

// Bounds worst-case memory while Redis is failing — unclaimed entries (the common
// case: most messages are never redelivered) would otherwise sit in
// `inMemoryClaims` forever.
const IN_MEMORY_SWEEP_INTERVAL_MS = 10 * 60 * 1000;

/**
 * The single shared dedupe seam for inbound platform events (candidate 1,
 * architecture review 2026-08-06). Backed by an atomic Redis SET NX
 * (on the shared RedisConnectionProvider client, same as
 * GenerationLeaseService), or an in-process Map while Redis is failing
 * (RedisFailoverService). The Map is per instance: a redelivery that lands
 * on another instance is still stopped by the Cloud Tasks task name (about
 * 1 h) and the unique (conversation, externalId) on messages.
 */
@Injectable()
export class InboundEventDedupeService implements OnModuleDestroy {
    private readonly inMemoryClaims = new Map<string, number>();
    private readonly sweepTimer: NodeJS.Timeout;

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {
        this.sweepTimer = setInterval(
            () => this.sweepExpiredClaims(),
            IN_MEMORY_SWEEP_INTERVAL_MS
        ).unref();
    }

    onModuleDestroy(): void {
        clearInterval(this.sweepTimer);
    }

    private sweepExpiredClaims(): void {
        const now = Date.now();
        for (const [key, expiresAt] of this.inMemoryClaims) {
            if (expiresAt <= now) this.inMemoryClaims.delete(key);
        }
    }

    private key(platform: string, externalMessageId: string): string {
        return `${INBOUND_EVENT_DEDUPE_KEY_PREFIX}:${platform}:${externalMessageId}`;
    }

    private enqueueKey(platform: string, externalMessageId: string): string {
        return `${INBOUND_EVENT_ENQUEUED_KEY_PREFIX}:${platform}:${externalMessageId}`;
    }

    /**
     * True the first time this (platform, externalMessageId) pair is seen;
     * false on redelivery — callers must skip all downstream side effects.
     */
    async claim(platform: string, externalMessageId: string): Promise<boolean> {
        return this.claimKey(this.key(platform, externalMessageId));
    }

    /**
     * Drop the claim so the pair can be claimed again. Called when the Turn
     * that holds the claim fails: without it the Cloud Tasks retry reads the claim
     * as a platform redelivery and skips the message for good.
     */
    async release(platform: string, externalMessageId: string): Promise<void> {
        await this.releaseKey(this.key(platform, externalMessageId));
    }

    /**
     * True the first time InboundInboxService enqueues this pair. A Cloud
     * Tasks name is only reserved for ~1h, so without this the hourly
     * reconciliation sweep (25h lookback) would create a fresh task for every
     * recent message on every run. Separate from `claim`, which the Turn
     * itself takes.
     */
    async claimEnqueue(
        platform: string,
        externalMessageId: string
    ): Promise<boolean> {
        return this.claimKey(this.enqueueKey(platform, externalMessageId));
    }

    /** Drop the enqueue marker after a failed enqueue, so a redelivery retries. */
    async releaseEnqueue(
        platform: string,
        externalMessageId: string
    ): Promise<void> {
        await this.releaseKey(this.enqueueKey(platform, externalMessageId));
    }

    private claimKey(key: string): Promise<boolean> {
        return this.failover.run(
            async () =>
                (await this.redis.client.set(
                    key,
                    '1',
                    'EX',
                    INBOUND_EVENT_DEDUPE_TTL_SECONDS,
                    'NX'
                )) === 'OK',
            () => this.claimInMemory(key)
        );
    }

    private claimInMemory(key: string): boolean {
        const now = Date.now();
        const expiresAt = this.inMemoryClaims.get(key);
        if (expiresAt && expiresAt > now) return false;
        this.inMemoryClaims.set(
            key,
            now + INBOUND_EVENT_DEDUPE_TTL_SECONDS * 1000
        );
        return true;
    }

    private async releaseKey(key: string): Promise<void> {
        this.inMemoryClaims.delete(key);
        await this.failover.run(
            async () => {
                await this.redis.client.del(key);
            },
            () => undefined
        );
    }
}
