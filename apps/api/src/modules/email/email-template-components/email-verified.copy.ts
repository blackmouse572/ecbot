import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

export interface IEmailVerifiedCopy {
    subject: string;
    heading: string;
    greeting: (name?: string) => string;
    intro: string;
    warning: string;
    reference: string;
    support: string;
    signOff: string;
}

const COPY: Record<
    ENUM_MESSAGE_LANGUAGE,
    (homeName: string) => IEmailVerifiedCopy
> = {
    [ENUM_MESSAGE_LANGUAGE.EN]: homeName => ({
        subject: 'Your email is verified',
        heading: 'Your email is verified',
        greeting: name => (name ? `Hi ${name},` : 'Hi,'),
        intro: `The email address on your ${homeName} account is now verified. You can sign in and use everything as usual.`,
        warning: 'If you did not verify this address, contact us right away.',
        reference: 'Reference',
        support: 'Questions? Write to',
        signOff: `The ${homeName} team`,
    }),
    [ENUM_MESSAGE_LANGUAGE.VI]: homeName => ({
        subject: 'Email của bạn đã được xác minh',
        heading: 'Email của bạn đã được xác minh',
        greeting: name => (name ? `Chào ${name},` : 'Chào bạn,'),
        intro: `Địa chỉ email trên tài khoản ${homeName} của bạn đã được xác minh. Bạn có thể đăng nhập và sử dụng mọi thứ như bình thường.`,
        warning:
            'Nếu bạn không xác minh địa chỉ này, hãy liên hệ với chúng tôi ngay.',
        reference: 'Mã tham chiếu',
        support: 'Cần hỗ trợ? Hãy gửi email tới',
        signOff: `Đội ngũ ${homeName}`,
    }),
};

/** The "email verified" notice's wording, English when the language is unknown. */
export const emailVerifiedCopy = (
    language: string | undefined,
    homeName: string
): IEmailVerifiedCopy =>
    (COPY[language as ENUM_MESSAGE_LANGUAGE] ?? COPY[ENUM_MESSAGE_LANGUAGE.EN])(
        homeName
    );
