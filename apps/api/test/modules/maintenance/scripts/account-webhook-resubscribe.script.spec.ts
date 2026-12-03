import { ENUM_ACCOUNT_TYPE } from 'src/modules/account/enums/account.enum';
import { MaintenanceAccountWebhookResubscribeScript } from 'src/modules/maintenance/scripts/account-webhook-resubscribe.script';

// #503: Pages and Instagram accounts connected before referral fields were
// added keep their old subscription until they are subscribed again.
describe('MaintenanceAccountWebhookResubscribeScript', () => {
    const accounts = [
        {
            externalId: 'PAGE-1',
            type: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
            accessToken: 'enc-page',
        },
        {
            externalId: 'IG-1',
            type: ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE,
            accessToken: 'enc-ig',
        },
        {
            externalId: '777',
            type: ENUM_ACCOUNT_TYPE.TELEGRAM_BOT,
            accessToken: 'enc-tg',
        },
    ];
    const accountRepository = { find: jest.fn(async () => accounts) };
    const helperEncryption = {
        envelopeDecrypt: jest.fn((v: string) => `plain-${v}`),
    };
    const facebookWebhookService = {
        registerWebhook: jest.fn(async () => true),
        subscribePageWebhook: jest.fn(async () => true),
    };
    const instagramOAuthService = {
        subscribeWebhooks: jest.fn(async () => undefined),
    };
    const telegramOAuthService = {
        registerWebhook: jest.fn(async () => true),
    };
    const em = { fork: jest.fn(() => ({})) };

    const seed = () =>
        new MaintenanceAccountWebhookResubscribeScript(
            em as any,
            accountRepository as any,
            helperEncryption as any,
            facebookWebhookService as any,
            instagramOAuthService as any,
            telegramOAuthService as any
        );

    beforeEach(() => jest.clearAllMocks());

    it('subscribes each Page with messaging_referrals and each Instagram account again', async () => {
        const counts = await seed().run();

        expect(
            facebookWebhookService.subscribePageWebhook
        ).toHaveBeenCalledWith(
            [{ id: 'PAGE-1', access_token: 'plain-enc-page' }],
            expect.arrayContaining(['messaging_referrals'])
        );
        expect(instagramOAuthService.subscribeWebhooks).toHaveBeenCalledWith(
            'plain-enc-ig'
        );
        expect(counts).toEqual({ subscribed: 3, failed: 0 });
    });

    it('registers each Telegram bot webhook again, so it hears which channels it can post in', async () => {
        await seed().run();

        expect(telegramOAuthService.registerWebhook).toHaveBeenCalledWith(
            'plain-enc-tg',
            '777'
        );
    });

    it('refreshes the app-level page subscription once, so Messenger sends the new field', async () => {
        await seed().run();

        expect(facebookWebhookService.registerWebhook).toHaveBeenCalledTimes(1);
        expect(facebookWebhookService.registerWebhook).toHaveBeenCalledWith({
            object: 'page',
            fields: expect.arrayContaining(['messaging_referrals']),
        });
    });

    it('logs which account failed and why', async () => {
        helperEncryption.envelopeDecrypt.mockImplementationOnce(() => {
            throw new Error('not an envelope');
        });
        const instance = seed();
        const error = jest
            .spyOn(instance['logger'], 'error')
            .mockImplementation(() => undefined);

        const counts = await instance.run();

        expect(error).toHaveBeenCalledWith(
            expect.stringContaining('PAGE-1'),
            'not an envelope'
        );
        expect(counts).toEqual({ subscribed: 2, failed: 1 });
    });

    it('counts a failure and carries on with the rest', async () => {
        facebookWebhookService.subscribePageWebhook.mockResolvedValueOnce(
            false
        );

        const counts = await seed().run();

        expect(instagramOAuthService.subscribeWebhooks).toHaveBeenCalled();
        expect(counts).toEqual({ subscribed: 2, failed: 1 });
    });
});
