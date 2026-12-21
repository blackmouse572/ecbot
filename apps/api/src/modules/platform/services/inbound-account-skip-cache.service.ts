import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import {
    INBOUND_ACCOUNT_SKIP_KEY_PREFIX,
    INBOUND_ACCOUNT_SKIP_RECHECK_MS,
    INBOUND_ACCOUNT_SKIP_TTL_MS,
} from '../constants/inbound-account-skip.constant';
import { IInboundAccountSkip } from '../interfaces/inbound-account-skip.interface';

/**
 * Remembers channels whose inbound events are only ever skipped (no agent
 * linked, or deleted), keyed by the page/bot id events carry, so
 * MessageProcessorService skips them without reading the database. Shared
 * across instances through the cache store (Redis, with an in-process
 * fallback while Redis is down). InboundAccountSkipCacheSubscriber clears an
 * entry whenever its account row is written.
 *
 * A cache failure is a miss: the event falls through to the database read,
 * exactly as before this cache existed.
 */
@Injectable()
export class InboundAccountSkipCacheService {
    private readonly logger = new Logger(InboundAccountSkipCacheService.name);

    constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {}

    /**
     * The remembered channel as an account the skip checks can read: only
     * `id`, `type`, `deletedAt` and `chatbot` (always empty) are set, and the
     * caller skips before anything else is read.
     */
    async get(accountKey: string): Promise<AccountEntity | undefined> {
        let skip: IInboundAccountSkip | undefined;

        try {
            skip = await this.cache.get<IInboundAccountSkip>(
                this.key(accountKey)
            );
        } catch (error: unknown) {
            this.logger.warn(`Skip cache read failed: ${String(error)}`);
            return undefined;
        }

        if (!skip) return undefined;

        // SAFETY: a partial account. Callers only read id, type, deletedAt and
        // chatbot, and skip the event before anything else is touched.
        return {
            id: skip.id,
            type: skip.type,
            deletedAt: skip.deletedAt ? new Date(skip.deletedAt) : undefined,
            chatbot: undefined,
        } as AccountEntity;
    }

    async remember(accountKey: string, account: AccountEntity): Promise<void> {
        const skip: IInboundAccountSkip = {
            id: account.id,
            type: account.type,
            deletedAt: account.deletedAt
                ? new Date(account.deletedAt).toISOString()
                : null,
        };

        try {
            await this.cache.set(
                this.key(accountKey),
                skip,
                INBOUND_ACCOUNT_SKIP_TTL_MS
            );
        } catch (error: unknown) {
            this.logger.warn(`Skip cache write failed: ${String(error)}`);
        }
    }

    /**
     * Clears the channel now, and once more after the write that changed it
     * has surely committed (see INBOUND_ACCOUNT_SKIP_RECHECK_MS).
     */
    forget(accountKey: string): void {
        this.delete(accountKey);
        setTimeout(
            () => this.delete(accountKey),
            INBOUND_ACCOUNT_SKIP_RECHECK_MS
        ).unref();
    }

    private delete(accountKey: string): void {
        this.cache.del(this.key(accountKey)).catch((error: unknown) => {
            this.logger.warn(`Skip cache delete failed: ${String(error)}`);
        });
    }

    private key(accountKey: string): string {
        return `${INBOUND_ACCOUNT_SKIP_KEY_PREFIX}:${accountKey}`;
    }
}
