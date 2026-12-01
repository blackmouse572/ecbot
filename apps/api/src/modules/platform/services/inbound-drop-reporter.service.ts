import { Injectable, Logger } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import {
    INBOUND_DROP_CLAIM_PREFIX,
    INBOUND_DROP_EVENT,
    INBOUND_DROP_REPORT_WINDOW_SECONDS,
} from '../constants/inbound-drop.constant';
import { IInboundDrop } from '../interfaces/inbound-drop.interface';
import { ChannelRateLimitService } from './channel-rate-limit.service';

/**
 * Reports an inbound message lost to a fault. Always logged as a structured
 * warn (`inbound.dropped`); sent to Sentry as one issue per reason and
 * platform, at most once a window per page across all api instances.
 * Never throws: a reporting failure must not change how the message is handled.
 */
@Injectable()
export class InboundDropReporterService {
    private readonly logger = new Logger(InboundDropReporterService.name);

    constructor(private readonly rateLimit: ChannelRateLimitService) {}

    async report(drop: IInboundDrop): Promise<void> {
        const { level = 'warning', detail, ...ids } = drop;
        this.logger.warn(
            { event: INBOUND_DROP_EVENT, ...ids, ...(detail && { detail }) },
            `inbound message dropped: ${drop.reason}`
        );

        const page = ids.accountId ?? ids.accountKey ?? '';
        const first = await this.rateLimit.claim(
            `${INBOUND_DROP_CLAIM_PREFIX}:${drop.reason}:${drop.platform}:${page}`,
            1,
            INBOUND_DROP_REPORT_WINDOW_SECONDS
        );
        if (!first) return;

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
}
