import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { RedisFailoverService } from '@app/common/redis/redis-failover.service';
import { Injectable, OnModuleDestroy } from '@nestjs/common';

const KEY_PREFIX = 'channel-rate';

// Bounds worst-case memory while Redis is failing — a caller that stops sending
// requests would otherwise leave its window entry in `inMemoryWindows` forever.
const IN_MEMORY_SWEEP_INTERVAL_MS = 10 * 60 * 1000;

interface InMemoryWindow {
    count: number;
    expiresAt: number;
}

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
export class ChannelRateLimitService implements OnModuleDestroy {
    private readonly inMemoryWindows = new Map<string, InMemoryWindow>();
    private readonly sweepTimer: NodeJS.Timeout;

    constructor(
        private readonly redis: RedisConnectionProvider,
        private readonly failover: RedisFailoverService
    ) {
        this.sweepTimer = setInterval(
            () => this.sweepExpiredWindows(),
            IN_MEMORY_SWEEP_INTERVAL_MS
        ).unref();
    }

    onModuleDestroy(): void {
        clearInterval(this.sweepTimer);
    }

    private sweepExpiredWindows(): void {
        const now = Date.now();
        for (const [key, window] of this.inMemoryWindows) {
            if (window.expiresAt <= now) this.inMemoryWindows.delete(key);
        }
    }

    /**
     * Consume one unit of `identity`'s budget. Returns false once the window is
     * exhausted.
     *
     * INCR-then-set-TTL is atomic on the counter, so parallel requests can't
     * both read the same pre-increment value and slip past the limit — the
     * read-modify-write the preview session service uses can.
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
                const used = await client.incr(key);
                // Only the call that created the counter sets the expiry, so
                // the window is fixed rather than sliding forward on every
                // request.
                if (used === 1) await client.expire(key, windowSeconds);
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
        const now = Date.now();
        const window = this.inMemoryWindows.get(key);
        if (!window || window.expiresAt <= now) {
            this.inMemoryWindows.set(key, {
                count: 1,
                expiresAt: now + windowSeconds * 1000,
            });
            return true;
        }
        window.count += 1;
        return window.count <= limit;
    }
}
