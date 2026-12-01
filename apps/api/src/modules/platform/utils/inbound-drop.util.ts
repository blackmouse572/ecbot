import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import {
    INBOUND_DROP_EVENT,
    INBOUND_DROP_REPORT_INTERVAL_MS,
    INBOUND_DROP_THROTTLE_MAX_KEYS,
    INBOUND_SKIP_EVENT,
} from '../constants/inbound-drop.constant';
import {
    IInboundDrop,
    IInboundSkip,
} from '../interfaces/inbound-drop.interface';

const lastReported = new Map<string, number>();

/** Test seam: forget which drops were already sent to Sentry. */
export function resetInboundDropThrottle(): void {
    lastReported.clear();
}

function shouldReport(key: string): boolean {
    const now = Date.now();
    const last = lastReported.get(key);
    if (last !== undefined && now - last < INBOUND_DROP_REPORT_INTERVAL_MS) {
        return false;
    }
    if (lastReported.size >= INBOUND_DROP_THROTTLE_MAX_KEYS) {
        lastReported.clear();
    }
    lastReported.set(key, now);
    return true;
}

/**
 * An inbound message lost to a fault. Always logged as a structured warn;
 * sent to Sentry as one issue per reason and platform, at most once an hour
 * per page.
 */
export function reportInboundDrop(logger: Logger, drop: IInboundDrop): void {
    const { level = 'warning', detail, ...ids } = drop;
    logger.warn(
        { event: INBOUND_DROP_EVENT, ...ids, ...(detail && { detail }) },
        `inbound message dropped: ${drop.reason}`
    );

    const page = ids.accountId ?? ids.accountKey ?? '';
    if (!shouldReport(`${drop.reason}:${drop.platform}:${page}`)) return;

    Sentry.captureMessage(
        `Inbound dropped: ${drop.reason} (${drop.platform})`,
        {
            level,
            fingerprint: ['inbound-drop', drop.reason, drop.platform],
            tags: {
                inbound_drop: drop.reason,
                platform: drop.platform,
                ...(ids.accountKey && { account_key: ids.accountKey }),
                ...(ids.accountId && { account_id: ids.accountId }),
                ...(ids.workspaceId && { workspace_id: ids.workspaceId }),
            },
            ...(detail && { extra: { detail } }),
        }
    );
}

/** An inbound message the agent chose not to answer. Info log only. */
export function logInboundSkip(logger: Logger, skip: IInboundSkip): void {
    logger.log(
        { event: INBOUND_SKIP_EVENT, ...skip },
        `inbound message skipped: ${skip.reason}`
    );
}
