import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import {
    ENUM_REDIS_FAILOVER_CLIENT,
    REDIS_FAILOVER_REPLAY_MAX,
    REDIS_FAILOVER_SKIP_MS,
    REDIS_FAILOVER_TIMEOUT_MS,
} from './redis-failover.constant';

/**
 * Every Redis use goes through `run`: try Redis, and on any failure (an `ERR`
 * reply such as a suspended Upstash database, a dropped connection, or no
 * answer within REDIS_FAILOVER_TIMEOUT_MS) answer from the caller's fallback.
 * After a failure this instance skips Redis for REDIS_FAILOVER_SKIP_MS, so a
 * network outage costs one slow call per window instead of one per request;
 * the first call after the window tries Redis again. No pings, no polling.
 *
 * A write answered by a fallback can pass `replay`, the same write as a Redis
 * command. Replays are kept in order and run once Redis answers again, so a
 * claim, delete or session written during the outage reaches Redis and
 * holds across instances after it.
 *
 * One instance per Redis client (ENUM_REDIS_FAILOVER_CLIENT), so a failing
 * cache client does not push the queue client onto fallbacks, or back.
 * One failed call is only logged: on a CPU-throttled instance a late timer
 * reads as a timeout although Redis answered (Sentry NODE-NESTJS-8, hourly).
 * An outage goes to Sentry when the first call after the skip window fails
 * too, and only a reported outage sends a recovery event. Both are grouped
 * across instances by fingerprint.
 */
@Injectable()
export class RedisFailoverService {
    private readonly logger: Logger;
    private skipUntil = 0;
    private downSince?: number;
    private reported = false;
    private replays: Array<() => Promise<unknown>> = [];
    private replaying = false;

    constructor(
        private readonly client: ENUM_REDIS_FAILOVER_CLIENT = ENUM_REDIS_FAILOVER_CLIENT.QUEUE
    ) {
        this.logger = new Logger(`${RedisFailoverService.name}:${client}`);
    }

    /** True while this instance is answering from fallbacks without trying Redis. */
    get skipping(): boolean {
        return Date.now() < this.skipUntil;
    }

    /** Resolves when the skip window ends, so the next call tries Redis again. */
    async waitForRetry(): Promise<void> {
        const left = this.skipUntil - Date.now();
        if (left > 0) await new Promise(resolve => setTimeout(resolve, left));
    }

    async run<T>(
        primary: () => Promise<T>,
        fallback: () => T | Promise<T>,
        replay?: () => Promise<unknown>
    ): Promise<T> {
        if (this.skipping) return this.fallBack(fallback, replay);

        let result: T;
        try {
            result = await this.withTimeout(primary());
        } catch (error: unknown) {
            this.failed(error);
            return this.fallBack(fallback, replay);
        }

        if (this.downSince !== undefined) this.recovered();
        return result;
    }

    private fallBack<T>(
        fallback: () => T | Promise<T>,
        replay?: () => Promise<unknown>
    ): T | Promise<T> {
        if (replay) {
            if (this.replays.length >= REDIS_FAILOVER_REPLAY_MAX) {
                this.replays.shift();
            }
            this.replays.push(replay);
        }

        return fallback();
    }

    private withTimeout<T>(promise: Promise<T>): Promise<T> {
        let timer: NodeJS.Timeout;
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(
                () =>
                    reject(
                        new Error(
                            `Redis did not answer within ${REDIS_FAILOVER_TIMEOUT_MS} ms`
                        )
                    ),
                REDIS_FAILOVER_TIMEOUT_MS
            );
        });

        return Promise.race([promise, timeout]).finally(() =>
            clearTimeout(timer)
        );
    }

    private failed(error: unknown): void {
        this.skipUntil = Date.now() + REDIS_FAILOVER_SKIP_MS;
        const reason = error instanceof Error ? error.message : String(error);
        // Every failure is logged: only calls outside a skip window reach
        // Redis, so this is at most a handful per window per instance.
        this.logger.warn(`Redis call failed, using fallback: ${reason}`);
        if (this.downSince === undefined) {
            this.downSince = Date.now();
            return;
        }
        if (this.reported) return;

        this.reported = true;
        Sentry.captureException(error, {
            level: 'error',
            fingerprint: ['redis-failover', 'down', this.client],
            tags: { redis_client: this.client },
            extra: {
                message: 'Redis down: running on fallback',
                downForSeconds: Math.round(
                    (Date.now() - this.downSince) / 1000
                ),
            },
        });
    }

    private recovered(): void {
        const downForSeconds = Math.round(
            (Date.now() - (this.downSince ?? Date.now())) / 1000
        );
        this.downSince = undefined;
        this.logger.log(
            `Redis recovered after ${downForSeconds} s, replaying ${this.replays.length} writes`
        );
        if (this.reported) {
            this.reported = false;
            this.reportRecovery(downForSeconds);
        }
        void this.flushReplays();
    }

    private reportRecovery(downForSeconds: number): void {
        // Warning, not info: instrument.ts drops info events before Sentry.
        Sentry.captureMessage('Redis recovered', {
            level: 'warning',
            fingerprint: ['redis-failover', 'recovered', this.client],
            tags: { redis_client: this.client },
            extra: { downForSeconds, replays: this.replays.length },
        });
    }

    /** Runs kept writes in order; stops and keeps the rest if Redis fails again. */
    private async flushReplays(): Promise<void> {
        if (this.replaying) return;
        this.replaying = true;
        try {
            while (this.replays.length > 0 && !this.skipping) {
                const replay = this.replays[0];
                try {
                    await this.withTimeout(replay());
                } catch (error: unknown) {
                    this.failed(error);
                    return;
                }
                this.replays.shift();
            }
        } finally {
            this.replaying = false;
        }
    }
}
