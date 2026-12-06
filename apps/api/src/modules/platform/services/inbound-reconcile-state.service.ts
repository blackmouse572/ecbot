import { REDIS_AVAILABLE } from '@app/common/redis/redis-availability.provider';
import { RedisConnectionProvider } from '@app/common/redis/redis-connection.provider';
import { Inject, Injectable } from '@nestjs/common';
import {
    RECONCILE_LOOKBACK_SECONDS,
    RECONCILE_STATE_KEY_PREFIX,
    RECONCILE_SWEEP_LOCK_SECONDS,
} from '../constants/inbound-reconciliation.constant';

/**
 * What the hourly reconciliation sweep remembers between runs: a lock so only
 * one instance sweeps per hour, and when each account was last swept, so a
 * sweep reads only what came in since instead of the full 25h every hour.
 * Fails open: without Redis a sweep runs and reads the full lookback.
 */
@Injectable()
export class InboundReconcileStateService {
    private readonly memory = new Map<string, number>();

    constructor(
        private readonly redis: RedisConnectionProvider,
        @Inject(REDIS_AVAILABLE) private readonly redisAvailable: boolean
    ) {}

    /** True for the first caller this hour. */
    async claimSweep(): Promise<boolean> {
        const key = `${RECONCILE_STATE_KEY_PREFIX}:sweep`;
        if (!this.redisAvailable) {
            const until = this.memory.get(key);
            if (until && until > Date.now()) return false;
            this.memory.set(
                key,
                Date.now() + RECONCILE_SWEEP_LOCK_SECONDS * 1000
            );
            return true;
        }
        try {
            const result = await this.redis.client.set(
                key,
                '1',
                'EX',
                RECONCILE_SWEEP_LOCK_SECONDS,
                'NX'
            );
            return result === 'OK';
        } catch {
            return true;
        }
    }

    async lastSweptAt(accountId: string): Promise<Date | undefined> {
        const key = this.accountKey(accountId);
        let value: number | undefined;
        if (!this.redisAvailable) {
            value = this.memory.get(key);
        } else {
            try {
                const raw = await this.redis.client.get(key);
                value = raw ? Number(raw) : undefined;
            } catch {
                return undefined;
            }
        }
        return value ? new Date(value) : undefined;
    }

    async markSwept(accountId: string, at: Date): Promise<void> {
        const key = this.accountKey(accountId);
        if (!this.redisAvailable) {
            this.memory.set(key, at.getTime());
            return;
        }
        try {
            await this.redis.client.set(
                key,
                String(at.getTime()),
                'EX',
                RECONCILE_LOOKBACK_SECONDS
            );
        } catch {
            // The next sweep just reads the full lookback.
        }
    }

    private accountKey(accountId: string): string {
        return `${RECONCILE_STATE_KEY_PREFIX}:last:${accountId}`;
    }
}
