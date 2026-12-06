import { BoundedTtlMap } from '@app/common/redis/bounded-ttl-map';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { REDIS_FAILOVER_MEMORY_MAX_ENTRIES } from '@app/common/redis/redis-failover.constant';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { Injectable } from '@nestjs/common';

const KEY_PREFIX = 'channel-rate';

/**
 * Fixed-window request counter for the eccho-issued channels, keyed by whatever
 * identifies the caller — a ClientCredential for the API channel, a visitor
 * session for the widget.
 *
 * The global `@Throttle` guard cannot do this job: it counts in-process memory,
 * so the real limit multiplies by the number of pods, and it keys on IP, which
 * collapses to the load balancer's address for widget traffic. This counts in
 * Redis, shared across pods, keyed on the caller's own identity. While Redis
 * is failing (RedisFailoverService) it counts per instance in memory, so the
 * real limit multiplies by the number of pods until Redis is back: losing
 * some of the ceiling beats a limiter that takes the channel down.
 */
@Injectable()
export class ChannelRateLimitService {
    // Request count per window; the entry's TTL is the window.
    private readonly inMemoryWindows = new BoundedTtlMap<{ count: number }>(
        REDIS_FAILOVER_MEMORY_MAX_ENTRIES
    );

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {}

    /**
     * Consume one unit of `identity`'s budget. Returns false once the window is
     * exhausted.
     *
     * The window is created with its TTL first (SET NX EX), then INCR'd:
     * INCR is atomic, so parallel requests can't both read the same
     * pre-increment value and slip past the limit, and the counter never
     * exists without a TTL, even if a call times out between the two.
     */
    async claim(
        identity: string,
        limit: number,
        windowSeconds: number
    ): Promise<boolean> {
        const key = `${KEY_PREFIX}:${identity}`;

        return this.failover.run(
            async () => {
                const client = this.redis.client;
                // NX: only the first call of a window sets the expiry, so the
                // window is fixed rather than sliding on every request.
                await client.set(key, 0, 'EX', windowSeconds, 'NX');
                const used = await client.incr(key);
                return used <= limit;
            },
            () => this.claimInMemory(key, limit, windowSeconds)
        );
    }

    /** Drop `identity`'s window, so the next claim starts a fresh count. */
    async reset(identity: string): Promise<void> {
        const key = `${KEY_PREFIX}:${identity}`;
        this.inMemoryWindows.delete(key);
        // A window left behind in Redis only expires on its own.
        await this.failover.run(
            async () => {
                await this.redis.client.del(key);
            },
            () => undefined
        );
    }

    private claimInMemory(
        key: string,
        limit: number,
        windowSeconds: number
    ): boolean {
        const window = this.inMemoryWindows.get(key);
        if (!window) {
            this.inMemoryWindows.set(key, { count: 1 }, windowSeconds * 1000);
            return true;
        }
        window.count += 1;
        return window.count <= limit;
    }
}
