import { HelperDateService } from 'src/common/helper/services/helper.date.service';
import { ResendProvider } from '@app/modules/email/providers/resend';
import { renderTemplate } from '@app/modules/email/constraint/templates';
import { EmailSubject } from '@app/modules/email/enum/email-subject.enum';

jest.mock('@app/modules/email/constraint/templates', () => ({
    renderTemplate: jest.fn().mockResolvedValue('<html />'),
}));

describe('ResendProvider.sendOnboarded', () => {
    const sendEmail = jest.fn();
    const render = renderTemplate as jest.Mock;
    const values: Record<string, any> = {
        'email.fromEmail': 'Ecbot <onboarding@ecbot.dev>',
        'email.notificationFromEmail': 'Ecbot <notification@ecbot.dev>',
        'home.name': 'Ecbot',
        'home.url': 'https://app.ecbot.dev',
    };
    const config = { get: (key: string) => values[key] } as any;
    const provider = new ResendProvider(
        { sendEmail } as any,
        config,
        new HelperDateService(config)
    );

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('links to the workspace dashboard and sends from the onboarding address', async () => {
        await provider.sendOnboarded(
            { name: 'Lan', email: 'lan@b.com' },
            {
                workspaceName: 'Spa Hoa Xinh',
                dashboardUrl: '/spa-hoa-xinh/dashboard',
                language: 'vi',
            }
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.Onboarded,
            expect.objectContaining({
                name: 'Lan',
                workspaceName: 'Spa Hoa Xinh',
                dashboardUrl: 'https://app.ecbot.dev/spa-hoa-xinh/dashboard',
                homeUrl: 'https://app.ecbot.dev',
                language: 'vi',
            })
        );
        expect(sendEmail).toHaveBeenCalledWith(
            expect.objectContaining({
                from: 'Ecbot <onboarding@ecbot.dev>',
                to: 'lan@b.com',
                subject: 'Chào mừng đến Ecbot, Spa Hoa Xinh đã sẵn sàng',
            })
        );
    });
});
