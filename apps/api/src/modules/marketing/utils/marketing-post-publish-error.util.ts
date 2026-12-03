import { isAxiosError } from 'axios';
import { ENUM_MARKETING_POST_ERROR as E } from '../enums/marketing-post.enum';

/** A channel refused a post, with the kind of fix the shop needs. */
export class MarketingPostPublishError extends Error {
    constructor(
        readonly code: E,
        message: string
    ) {
        super(message);
    }
}

/**
 * Meta (Facebook, Instagram, Threads) Graph errors: 190 is a dead login,
 * 10 and 200-299 a missing permission. The message is Meta's own reason.
 */
export function metaPublishError(
    error: unknown,
    channel: string
): MarketingPostPublishError {
    if (!isAxiosError(error) || !error.response) {
        return new MarketingPostPublishError(
            E.FAILED,
            `${channel}: ${error instanceof Error ? error.message : String(error)}`
        );
    }
    const body = error.response.data as
        { error?: { code?: number; message?: string } } | undefined;
    const code = body?.error?.code;
    const reason = body?.error?.message ?? `HTTP ${error.response.status}`;
    const kind =
        code === 190
            ? E.NOT_CONNECTED
            : code === 10 || (code !== undefined && code >= 200 && code < 300)
              ? E.NEEDS_PERMISSION
              : E.FAILED;
    return new MarketingPostPublishError(kind, `${channel}: ${reason}`);
}

/** Telegram Bot API errors: 401 a revoked token, a missing chat or rights is the channel setup. */
export function telegramPublishError(
    error: unknown
): MarketingPostPublishError {
    if (!isAxiosError(error) || !error.response) {
        return new MarketingPostPublishError(
            E.FAILED,
            `Telegram: ${error instanceof Error ? error.message : String(error)}`
        );
    }
    const body = error.response.data as { description?: string } | undefined;
    const reason = body?.description ?? `HTTP ${error.response.status}`;
    const status = error.response.status;
    const kind =
        status === 401
            ? E.NOT_CONNECTED
            : status === 403 || /chat not found|not enough rights/i.test(reason)
              ? E.CHANNEL_NOT_SET
              : E.FAILED;
    return new MarketingPostPublishError(kind, `Telegram: ${reason}`);
}
