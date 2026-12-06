import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import {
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
 * The first failure of an outage and the first success after it each send one
 * Sentry event (fixed fingerprints, so every instance groups into one issue).
 */
@Injectable()
export class RedisFailoverService {
    private readonly logger = new Logger(RedisFailoverService.name);
    private skipUntil = 0;
    private downSince?: number;

    /** True while this instance is answering from fallbacks without trying Redis. */
    get skipping(): boolean {
        return Date.now() < this.skipUntil;
    }

    async run<T>(
        primary: () => Promise<T>,
        fallback: () => T | Promise<T>
    ): Promise<T> {
        if (this.skipping) return fallback();

        let result: T;
        try {
            result = await this.withTimeout(primary());
        } catch (error: unknown) {
            this.failed(error);
            return fallback();
        }
        if (this.downSince !== undefined) this.recovered();
        return result;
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
        if (this.downSince !== undefined) return;

        this.downSince = Date.now();
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.error(`Redis down, running on fallback: ${reason}`);
        Sentry.captureMessage('Redis down: running on fallback', {
            level: 'error',
            fingerprint: ['redis-failover', 'down'],
            extra: { reason },
        });
    }

    private recovered(): void {
        const downForSeconds = Math.round(
            (Date.now() - (this.downSince ?? Date.now())) / 1000
        );
        this.downSince = undefined;
        this.logger.log(`Redis recovered after ${downForSeconds} s`);
        Sentry.captureMessage('Redis recovered', {
            level: 'info',
            fingerprint: ['redis-failover', 'recovered'],
            extra: { downForSeconds },
        });
    }
}
