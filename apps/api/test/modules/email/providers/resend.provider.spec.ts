import { HelperDateService } from 'src/common/helper/services/helper.date.service';
import { ResendProvider } from '@app/modules/email/providers/resend';
import { renderTemplate } from '@app/modules/email/constraint/templates';
import { EmailSubject } from '@app/modules/email/enum/email-subject.enum';

jest.mock('@app/modules/email/constraint/templates', () => ({
    renderTemplate: jest.fn().mockResolvedValue('<html />'),
}));

// #141: a Vietnamese sign-up got an English email whose expiry date was
// empty and whose support address was a placeholder.
describe('ResendProvider.sendVerification', () => {
    const sendEmail = jest.fn();
    const render = renderTemplate as jest.Mock;

    const build = (overrides: Record<string, any> = {}) => {
        const values: Record<string, any> = {
            'email.fromEmail': 'Ecbot <noreply@ecbot.dev>',
            'email.supportEmail': undefined,
            'home.name': 'Ecbot',
            'home.url': 'https://app.ecbot.dev',
            'app.timezone': 'Asia/Ho_Chi_Minh',
            ...overrides,
        };
        const config = { get: (key: string) => values[key] } as any;
        return new ResendProvider(
            { sendEmail } as any,
            config,
            new HelperDateService(config)
        );
    };

    // The job comes back from the queue as JSON, so the date is a string.
    const data = (language?: string) =>
        ({
            otp: '482913',
            expiredAt: '2026-10-01T03:05:00.000Z',
            reference: 'REF-1',
            language,
        }) as any;

    const props = () => render.mock.calls[0][1];

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('sends a Vietnamese user the Vietnamese email and subject', async () => {
        await build().sendVerification(
            { name: 'Chi Huong', email: 'chi@b.com' },
            data('vi')
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.EmailVerification,
            expect.objectContaining({ language: 'vi', name: 'Chi Huong' })
        );
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Mã xác minh email của bạn'
        );
    });

    it('keeps the English subject for everyone else', async () => {
        await build().sendVerification(
            { name: 'Chi', email: 'chi@b.com' },
            data()
        );

        expect(sendEmail.mock.calls[0][0].subject).toBe(
            EmailSubject.EmailVerification
        );
    });

    it('shows when the code expires, even with the date as a string', async () => {
        await build().sendVerification(
            { name: 'Chi', email: 'chi@b.com' },
            data()
        );

        // 03:05 UTC is 10:05 in Ho Chi Minh City.
        expect(props().expiredAt).toMatch(/10:05/);
        expect(props().expiredAt).toMatch(/2026/);
    });

    // Sign-up is open to every country: without a zone, someone abroad
    // reads the server's local time as their own.
    it('labels the expiry time with its timezone', async () => {
        await build().sendVerification(
            { name: 'Chi', email: 'chi@b.com' },
            data('vi')
        );

        expect(props().expiredAt).toMatch(/GMT\+7/);
    });

    it('passes no support address when none is configured', async () => {
        await build().sendVerification(
            { name: 'Chi', email: 'chi@b.com' },
            data()
        );

        expect(props().supportEmail).toBeUndefined();
    });
});

// #187: the reset email carried a link and a code, was English-only, and
// shared a generic subject with every other email.
describe('ResendProvider.sendResetPassword', () => {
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
    // From the queue as JSON: the date is a string.
    const data = (language?: string) =>
        ({
            url: 'https://app.ecbot.dev/reset-password?token=abc',
            otp: '482913',
            expiredDate: '2026-10-01T03:05:00.000Z',
            language,
        }) as any;
    const props = () => render.mock.calls[0][1];

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('sends a Vietnamese user the Vietnamese email with its own subject', async () => {
        await provider.sendResetPassword(
            { name: 'Chi', email: 'chi@b.com' },
            data('vi')
        );

        expect(props()).toMatchObject({ language: 'vi' });
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Đặt lại mật khẩu Ecbot'
        );
    });

    it('names the product in the English subject too', async () => {
        await provider.sendResetPassword(
            { name: 'Chi', email: 'chi@b.com' },
            data()
        );

        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Reset your Ecbot password'
        );
    });

    it('shows when the link expires, with its timezone', async () => {
        await provider.sendResetPassword(
            { name: 'Chi', email: 'chi@b.com' },
            data()
        );

        expect(props().expiredDate).toMatch(/Oct 1, 2026.*10:05.*GMT\+7/);
    });

    it('sends only the link: the page no longer asks for a code', async () => {
        await provider.sendResetPassword(
            { name: 'Chi', email: 'chi@b.com' },
            data()
        );

        expect(props().url).toBe(
            'https://app.ecbot.dev/reset-password?token=abc'
        );
        expect(props()).not.toHaveProperty('otp');
    });
});

describe('ResendProvider team emails', () => {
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
    const props = () => render.mock.calls[0][1];
    const subject = () => sendEmail.mock.calls[0][0].subject;

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('handoff: links to the conversation and names the chatbot, in its language', async () => {
        await provider.sendHandoff(
            { name: 'Chi', email: 'chi@b.com' },
            {
                chatbotName: 'Linh',
                workspaceName: 'Kunmart',
                reason: 'keyword_trigger',
                conversationUrl: '/kunmart/conversations/c-1',
                language: 'vi',
            }
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.Handoff,
            expect.objectContaining({
                conversationUrl:
                    'https://app.ecbot.dev/kunmart/conversations/c-1',
                reason: 'keyword_trigger',
                language: 'vi',
            })
        );
        expect(subject()).toBe('Khách hàng cần người hỗ trợ (Linh)');
    });

    it('tag notice (#288): names the tag in the subject and passes it to the template', async () => {
        await provider.sendHandoff(
            { name: 'Chi', email: 'chi@b.com' },
            {
                chatbotName: 'Linh',
                workspaceName: 'Kunmart',
                reason: 'tag_notice',
                tagName: 'Đã đặt đơn',
                conversationUrl: '/kunmart/conversations/c-1',
                language: 'vi',
            }
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.Handoff,
            expect.objectContaining({
                reason: 'tag_notice',
                tagName: 'Đã đặt đơn',
            })
        );
        expect(subject()).toBe(
            'Linh đã gắn thẻ "Đã đặt đơn" cho một khách hàng'
        );
    });

    it('member joined: tells the owner who joined, with a link to the members page', async () => {
        await provider.sendMemberJoined(
            { name: 'Chi', email: 'owner@b.com' },
            {
                memberName: 'Tran Linh',
                memberEmail: 'linh@b.com',
                workspaceName: 'Kunmart',
                membersUrl: '/kunmart/members',
            }
        );

        expect(props()).toMatchObject({
            name: 'Chi',
            memberName: 'Tran Linh',
            membersUrl: 'https://app.ecbot.dev/kunmart/members',
        });
        expect(subject()).toBe('Tran Linh joined Kunmart');
    });

    it('invitation: a localized subject naming the inviter and workspace (#185)', async () => {
        await provider.sendInvitationToWorkSpace(
            { name: '', email: 'invitee@b.com' },
            {
                invitationLink: 'https://app.ecbot.dev/join?token=abc',
                workspaceName: 'Kunmart',
                inviterName: 'Chi Nguyen',
                language: 'vi',
            }
        );

        expect(props()).toMatchObject({
            invitationLink: 'https://app.ecbot.dev/join?token=abc',
            workspaceName: 'Kunmart',
            inviterName: 'Chi Nguyen',
            language: 'vi',
        });
        expect(subject()).toBe(
            'Chi Nguyen đã mời bạn tham gia Kunmart trên Ecbot'
        );
    });

    // #247 review: user-chosen names go into the subject of mail sent from
    // our domain, so they are capped.
    it('invitation: caps long names in the subject', async () => {
        await provider.sendInvitationToWorkSpace(
            { name: '', email: 'invitee@b.com' },
            {
                invitationLink: 'https://app.ecbot.dev/join?token=abc',
                workspaceName: 'W'.repeat(200),
                inviterName: 'I'.repeat(200),
            }
        );

        expect(subject()).toBe(
            `${'I'.repeat(59)}… invited you to ${'W'.repeat(59)}… on Ecbot`
        );
    });

    it('channel disconnected: names the channel in the subject and the language', async () => {
        await provider.sendAccountBlocked(
            { name: 'Chi', email: 'owner@b.com' },
            {
                accountName: 'Kunmart Fanpage',
                reconnectUrl: '/kunmart/accounts/a-1',
                language: 'vi',
            }
        );

        expect(props()).toMatchObject({
            reconnectUrl: 'https://app.ecbot.dev/kunmart/accounts/a-1',
            language: 'vi',
        });
        expect(subject()).toBe('Kết nối lại Kunmart Fanpage');
    });
});

// An admin-created account got an unstyled English email with no way in, and
// an admin password reset sent nothing at all through Resend.
describe('ResendProvider admin password emails', () => {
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
    // From the queue as JSON: the date is a string.
    const data = (language?: string) =>
        ({
            password: 'G3FqxV9e34',
            passwordExpiredAt: '2026-10-15T11:16:19.000Z',
            language,
        }) as any;
    const props = () => render.mock.calls[0][1];

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('sends the new account email in Vietnamese with a sign-in link', async () => {
        await provider.sendCreate(
            { name: 'Chi', email: 'chi@b.com' },
            data('vi')
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.CreateAccount,
            expect.objectContaining({
                language: 'vi',
                password: 'G3FqxV9e34',
                loginUrl: 'https://app.ecbot.dev/login',
            })
        );
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Tài khoản Ecbot của bạn đã sẵn sàng'
        );
    });

    it('shows a readable expiry with its timezone', async () => {
        await provider.sendCreate({ name: 'Chi', email: 'chi@b.com' }, data());

        expect(props().passwordExpiredAt).toMatch(/Oct 15, 2026.*6:16.*GMT\+7/);
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Your Ecbot account is ready'
        );
    });

    it('sends the temporary password after an admin reset', async () => {
        await provider.sendTempPassword(
            { name: 'Chi', email: 'chi@b.com' },
            data('vi')
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.TempPassword,
            expect.objectContaining({
                password: 'G3FqxV9e34',
                loginUrl: 'https://app.ecbot.dev/login',
            })
        );
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Mật khẩu mới cho Ecbot'
        );
    });
});

// The welcome email is written in the sign-up's language and leads to the app.
describe('ResendProvider.sendWelcome', () => {
    const sendEmail = jest.fn();
    const render = renderTemplate as jest.Mock;
    const values: Record<string, any> = {
        'email.fromEmail': 'Ecbot <noreply@ecbot.dev>',
        'email.supportEmail': 'support@ecbot.dev',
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

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('sends the Vietnamese subject and passes the language to the template', async () => {
        await provider.sendWelcome(
            { name: 'Linh', email: 'linh@b.com' },
            { language: 'vi' }
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.Welcome,
            expect.objectContaining({
                language: 'vi',
                name: 'Linh',
                homeUrl: 'https://app.ecbot.dev',
            })
        );
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Linh ơi, còn 1 bước là bot trả lời khách được rồi'
        );
    });

    it('writes English when the job carries no language', async () => {
        await provider.sendWelcome({ name: 'Linh', email: 'linh@b.com' });

        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Linh, one step left before your bot can reply'
        );
    });
});

// Account and sign-in emails come from the onboarding address; alerts about
// an account that already exists come from the notification address.
describe('ResendProvider sender address', () => {
    const sendEmail = jest.fn();
    const values: Record<string, any> = {
        'email.fromEmail': 'Ecbot <onboarding@ecbot.dev>',
        'email.notificationFromEmail': 'Ecbot <notification@ecbot.dev>',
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
    const user = { name: 'Linh', email: 'linh@b.com' };
    const from = () => {
        expect(sendEmail).toHaveBeenCalledTimes(1);
        return sendEmail.mock.calls[0][0].from;
    };

    beforeEach(() => {
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('sends the welcome email from the onboarding address', async () => {
        await provider.sendWelcome(user);
        expect(from()).toBe('Ecbot <onboarding@ecbot.dev>');
    });

    it.each([
        ['password changed', () => provider.sendChangePassword(user)],
        ['account suspended', () => provider.sendAccountBanned(user)],
    ])('sends the %s email from the notification address', async (_, send) => {
        await send();
        expect(from()).toBe('Ecbot <notification@ecbot.dev>');
    });
});

// #738: the receipt had been rendered by the code template, with
// otp: 'verified' and an expiry equal to the send time.
describe('ResendProvider.sendEmailVerified', () => {
    const sendEmail = jest.fn();
    const render = renderTemplate as jest.Mock;
    const values: Record<string, any> = {
        'email.fromEmail': 'Ecbot <noreply@ecbot.dev>',
        'email.supportEmail': 'support@ecbot.dev',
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
    const props = () => render.mock.calls[0][1];

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('renders the verified subject, never the code email with a fake code', async () => {
        await provider.sendEmailVerified(
            { name: 'Linh', email: 'linh@b.com' },
            { reference: 'VER-1', language: 'en' }
        );

        expect(render).toHaveBeenCalledWith(
            EmailSubject.EmailVerified,
            expect.objectContaining({ name: 'Linh', reference: 'VER-1' })
        );
        expect(props()).not.toHaveProperty('otp');
        expect(props()).not.toHaveProperty('expiredAt');
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Your email is verified'
        );
    });

    it('writes Vietnamese when the payload carries vi', async () => {
        await provider.sendEmailVerified(
            { name: 'Linh', email: 'linh@b.com' },
            { reference: 'VER-1', language: 'vi' }
        );

        expect(props().language).toBe('vi');
        expect(sendEmail.mock.calls[0][0].subject).toBe(
            'Email của bạn đã được xác minh'
        );
    });

    it('carries the support address', async () => {
        await provider.sendEmailVerified(
            { name: 'Linh', email: 'linh@b.com' },
            { reference: 'VER-1' }
        );

        expect(props().supportEmail).toBe('support@ecbot.dev');
    });
});

describe('ResendProvider language plumbing', () => {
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
    const user = { name: 'Linh', email: 'linh@b.com' };
    const subject = () => sendEmail.mock.calls[0][0].subject;

    beforeEach(() => {
        render.mockClear();
        sendEmail.mockReset();
        sendEmail.mockResolvedValue({ error: null });
    });

    it('change password: Vietnamese subject and language', async () => {
        await provider.sendChangePassword(user, { language: 'vi' });

        expect(render.mock.calls[0][1].language).toBe('vi');
        expect(subject()).toBe('Mật khẩu của bạn đã được thay đổi');
    });

    it('account banned: Vietnamese subject and language', async () => {
        await provider.sendAccountBanned(user, { language: 'vi' });

        expect(render.mock.calls[0][1].language).toBe('vi');
        expect(subject()).toBe('Tài khoản của bạn đã bị tạm ngưng');
    });

    it('mobile verified: Vietnamese subject and language', async () => {
        await provider.sendMobileNumberVerified(user, {
            reference: 'VER-2',
            mobileNumber: '+84123456789',
            language: 'vi',
        });

        expect(render.mock.calls[0][1].language).toBe('vi');
        expect(subject()).toBe('Số điện thoại của bạn đã được xác minh');
    });

    it('defaults to English with no language in the payload', async () => {
        await provider.sendChangePassword(user);

        expect(subject()).toBe('Your password was changed');
    });
});
