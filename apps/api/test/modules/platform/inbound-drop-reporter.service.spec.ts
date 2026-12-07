import * as Sentry from '@sentry/nestjs';
import {
    ENUM_INBOUND_DROP,
    INBOUND_DROP_REPORT_WINDOW_SECONDS,
} from '@app/modules/platform/constants/inbound-drop.constant';
import { InboundDropReporterService } from '@app/modules/platform/services/inbound-drop-reporter.service';

jest.mock('@sentry/nestjs', () => ({
    captureMessage: jest.fn(),
    captureException: jest.fn(),
}));

describe('InboundDropReporterService', () => {
    const rateLimit = { claim: jest.fn() };
    let reporter: InboundDropReporterService;

    beforeEach(() => {
        jest.clearAllMocks();
        rateLimit.claim.mockResolvedValue(true);
        reporter = new InboundDropReporterService(rateLimit as any);
    });

    it('sends one Sentry issue per reason and platform, tagged with the page', async () => {
        await reporter.report({
            reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
            platform: 'FACEBOOK_PAGE',
            accountKey: 'page-1',
            externalMessageId: 'm_1',
        });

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

    it('claims a shared window per reason, platform and page before sending', async () => {
        await reporter.report({
            reason: ENUM_INBOUND_DROP.WEBHOOK_MISSED,
            platform: 'FACEBOOK_PAGE',
            accountId: 'acct-1',
        });

        expect(rateLimit.claim).toHaveBeenCalledWith(
            'inbound-drop:webhook_missed:FACEBOOK_PAGE:acct-1',
            1,
            INBOUND_DROP_REPORT_WINDOW_SECONDS
        );
    });

    it('skips Sentry when another instance already reported it this window', async () => {
        rateLimit.claim.mockResolvedValue(false);

        await reporter.report({
            reason: ENUM_INBOUND_DROP.SIGNATURE_REJECTED,
            platform: 'INSTAGRAM',
        });

        expect(Sentry.captureMessage).not.toHaveBeenCalled();
    });

    it('uses the given level and detail', async () => {
        await reporter.report({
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
});
