import * as Sentry from '@sentry/nestjs';
import { Logger } from '@nestjs/common';
import {
    ENUM_INBOUND_DROP,
    ENUM_INBOUND_SKIP,
    INBOUND_DROP_EVENT,
    INBOUND_DROP_REPORT_INTERVAL_MS,
    INBOUND_SKIP_EVENT,
} from '@app/modules/platform/constants/inbound-drop.constant';
import {
    logInboundSkip,
    reportInboundDrop,
    resetInboundDropThrottle,
} from '@app/modules/platform/utils/inbound-drop.util';

jest.mock('@sentry/nestjs', () => ({ captureMessage: jest.fn() }));

describe('inbound drop reporting', () => {
    const logger = { warn: jest.fn(), log: jest.fn() } as unknown as Logger;

    beforeEach(() => {
        jest.clearAllMocks();
        resetInboundDropThrottle();
        jest.useRealTimers();
    });

    it('logs a structured warn and sends one Sentry issue per reason and platform', () => {
        reportInboundDrop(logger, {
            reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
            platform: 'FACEBOOK_PAGE',
            accountKey: 'page-1',
            externalMessageId: 'm_1',
        });

        expect(logger.warn).toHaveBeenCalledWith(
            expect.objectContaining({
                event: INBOUND_DROP_EVENT,
                reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
                platform: 'FACEBOOK_PAGE',
                externalMessageId: 'm_1',
            }),
            expect.any(String)
        );
        expect(Sentry.captureMessage).toHaveBeenCalledWith(
            'Inbound dropped: no_account (FACEBOOK_PAGE)',
            expect.objectContaining({
                level: 'warning',
                fingerprint: ['inbound-drop', 'no_account', 'FACEBOOK_PAGE'],
                tags: expect.objectContaining({
                    inbound_drop: 'no_account',
                    platform: 'FACEBOOK_PAGE',
                    account_key: 'page-1',
                }),
            })
        );
    });

    it('sends the same reason for the same page to Sentry at most once an hour, but logs every drop', () => {
        jest.useFakeTimers();
        const drop = {
            reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
            platform: 'INSTAGRAM',
        };

        reportInboundDrop(logger, drop);
        reportInboundDrop(logger, drop);
        expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
        expect(logger.warn).toHaveBeenCalledTimes(2);

        jest.advanceTimersByTime(INBOUND_DROP_REPORT_INTERVAL_MS + 1);
        reportInboundDrop(logger, drop);
        expect(Sentry.captureMessage).toHaveBeenCalledTimes(2);
    });

    it('throttles each page on its own', () => {
        reportInboundDrop(logger, {
            reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
            platform: 'FACEBOOK_PAGE',
            accountKey: 'page-1',
        });
        reportInboundDrop(logger, {
            reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
            platform: 'FACEBOOK_PAGE',
            accountKey: 'page-2',
        });

        expect(Sentry.captureMessage).toHaveBeenCalledTimes(2);
    });

    it('uses the given level', () => {
        reportInboundDrop(logger, {
            reason: ENUM_INBOUND_DROP.ENQUEUE_FAILED,
            platform: 'ZALO_PAGE',
            level: 'error',
            detail: 'deadline exceeded',
        });

        expect(Sentry.captureMessage).toHaveBeenCalledWith(
            expect.any(String),
            expect.objectContaining({
                level: 'error',
                extra: { detail: 'deadline exceeded' },
            })
        );
    });

    it('logs a normal skip at info and never sends it to Sentry', () => {
        logInboundSkip(logger, {
            reason: ENUM_INBOUND_SKIP.BOT_DISABLED,
            platform: 'FACEBOOK_PAGE',
            accountId: 'acct-1',
            conversationId: 'conv-1',
            externalMessageId: 'm_1',
        });

        expect(logger.log).toHaveBeenCalledWith(
            expect.objectContaining({
                event: INBOUND_SKIP_EVENT,
                reason: ENUM_INBOUND_SKIP.BOT_DISABLED,
                conversationId: 'conv-1',
            }),
            expect.any(String)
        );
        expect(Sentry.captureMessage).not.toHaveBeenCalled();
    });
});
