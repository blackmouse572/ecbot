import { AwsSESProvider } from '@app/modules/email/providers/aws-ses';

describe('AwsSESProvider.sendResetPassword', () => {
    const send = jest.fn();
    const formatToIsoDate = jest.fn(() => '2026-08-30');

    const configValues: Record<string, any> = {
        'email.fromEmail': 'noreply@app.example.com',
        'email.supportEmail': 'support@app.example.com',
        'home.name': 'ecbot',
        'home.url': 'https://app.example.com',
    };
    const get = jest.fn((key: string) => configValues[key]);

    const build = () =>
        new AwsSESProvider(
            { send } as any,
            { formatToIsoDate } as any,
            { get } as any
        );

    beforeEach(() => {
        send.mockReset();
        send.mockResolvedValue(undefined);
        formatToIsoDate.mockClear();
    });

    it('passes the already-absolute reset-password url through unchanged, not re-prefixed with home.url', async () => {
        const provider = build();
        const absoluteUrl =
            'https://app.example.com/reset-password?token=tok-1';

        await provider.sendResetPassword(
            { name: 'Jane', email: 'jane@b.com' } as any,
            {
                url: absoluteUrl,
                expiredDate: new Date('2026-08-30T05:29:50.057Z'),
            } as any
        );

        expect(send).toHaveBeenCalledTimes(1);
        const [{ templateData }] = send.mock.calls[0];
        // Regression guard: this used to be
        // `${homeUrl}/${url}` — with `url` already absolute, that produced
        // "https://app.example.com/https://app.example.com/reset-password?...".
        expect(templateData.url).toBe(absoluteUrl);
        expect(templateData.url).not.toContain('app.example.com/https://');
    });

    it('sends no code: the link alone resets the password (#187)', async () => {
        const provider = build();

        await provider.sendResetPassword(
            { name: 'Jane', email: 'jane@b.com' } as any,
            {
                url: 'https://app.example.com/reset-password?token=tok-1',
                expiredDate: new Date('2026-08-30T05:29:50.057Z'),
            } as any
        );

        const [{ templateData }] = send.mock.calls[0];
        expect(templateData).not.toHaveProperty('otp');
    });

    // EMAIL_SUPPORT is optional now; SES fails to render a template whose
    // variable is missing, so an unset address is sent as "".
    it('sends an empty support address when none is configured', async () => {
        configValues['email.supportEmail'] = undefined;
        try {
            await build().sendResetPassword(
                { name: 'Jane', email: 'jane@b.com' } as any,
                {
                    url: 'https://app.example.com/reset-password?token=tok-1',
                    expiredDate: new Date('2026-08-30T05:29:50.057Z'),
                } as any
            );
        } finally {
            configValues['email.supportEmail'] = 'support@app.example.com';
        }

        const [{ templateData }] = send.mock.calls[0];
        expect(templateData.supportEmail).toBe('');
    });
});

describe('AwsSESProvider.sendOnboarded', () => {
    const send = jest.fn();
    const configValues: Record<string, any> = {
        'email.fromEmail': 'noreply@app.example.com',
        'email.supportEmail': 'support@app.example.com',
        'home.name': 'ecbot',
        'home.url': 'https://app.example.com',
    };
    const provider = new AwsSESProvider(
        { send } as any,
        {} as any,
        { get: (key: string) => configValues[key] } as any
    );
    const templateData = () => send.mock.calls[0][0].templateData;

    beforeEach(() => {
        send.mockReset();
        send.mockResolvedValue(undefined);
    });

    it('passes the language and the absolute dashboard link to the template', async () => {
        await provider.sendOnboarded(
            { name: 'lan', email: 'lan@b.com' },
            {
                workspaceName: 'Spa Hoa Xinh',
                dashboardUrl: '/spa-hoa-xinh/dashboard',
                language: 'vi',
            }
        );

        expect(templateData()).toEqual(
            expect.objectContaining({
                workspaceName: 'Spa Hoa Xinh',
                dashboardUrl: 'https://app.example.com/spa-hoa-xinh/dashboard',
                language: 'vi',
            })
        );
    });

    // The SES template has only the vi and en branches.
    it('falls back to English for any other language', async () => {
        await provider.sendOnboarded(
            { name: 'emma', email: 'emma@b.com' },
            {
                workspaceName: 'Willow Spa',
                dashboardUrl: '/willow-spa/dashboard',
                language: 'fr',
            }
        );

        expect(templateData().language).toBe('en');
    });
});
