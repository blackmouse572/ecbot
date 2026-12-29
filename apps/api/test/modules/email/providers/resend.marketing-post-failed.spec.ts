import { HelperDateService } from 'src/common/helper/services/helper.date.service';
import { ResendProvider } from '@app/modules/email/providers/resend';
import { renderTemplate } from '@app/modules/email/constraint/templates';
import { EmailSubject } from '@app/modules/email/enum/email-subject.enum';

jest.mock('@app/modules/email/constraint/templates', () => ({
    renderTemplate: jest.fn().mockResolvedValue('<html />'),
}));

describe('ResendProvider.sendMarketingPostFailed', () => {
    const sendEmail = jest.fn();
    const render = renderTemplate as jest.Mock;
    const values: Record<string, any> = {
        'email.fromEmail': 'Ecbot <noreply@ecbot.dev>',
        'home.name': 'Ecbot',
        'home.url': 'https://app.ecbot.dev',
        'app.timezone': 'Asia/Ho_Chi_Minh',
    };
    const config = { get: (key: string) => values[key] } as any;
    const provider = new ResendProvider(
        { sendEmail } as any,
        config,
        new HelperDateService(config)
    );
    const subject = () => sendEmail.mock.calls[0][0].subject;

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('names the accounts, quotes the post and links to the failed posts, in Vietnamese', async () => {
        await provider.sendMarketingPostFailed(
            { name: 'Chi', email: 'owner@b.com' },
            {
                accounts: 'Lumi Threads, Lumi IG',
                postText: 'Hộp quà Tết giảm 15%',
                postsUrl: '/lumi/marketing/posts?view=list&tab=FAILED',
                language: 'vi',
            }
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.MarketingPostFailed,
            expect.objectContaining({
                accounts: 'Lumi Threads, Lumi IG',
                postText: 'Hộp quà Tết giảm 15%',
                postsUrl:
                    'https://app.ecbot.dev/lumi/marketing/posts?view=list&tab=FAILED',
                language: 'vi',
            })
        );
        expect(subject()).toBe('Bài đăng chưa lên được Lumi Threads, Lumi IG');
    });

    it('writes English otherwise', async () => {
        await provider.sendMarketingPostFailed(
            { name: 'Chi', email: 'owner@b.com' },
            {
                accounts: 'Lumi Threads',
                postText: 'Gift box 15% off',
                postsUrl: '/lumi/marketing/posts?view=list&tab=FAILED',
            }
        );
        expect(subject()).toBe("A post didn't go out on Lumi Threads");
    });
});
