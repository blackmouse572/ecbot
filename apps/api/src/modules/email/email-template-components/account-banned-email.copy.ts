import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

export interface IAccountBannedEmailCopy {
    subject: string;
    heading: string;
    greeting: (name?: string) => string;
    intro: string;
    appeal: string;
    support: string;
    signOff: string;
}

const COPY: Record<
    ENUM_MESSAGE_LANGUAGE,
    (homeName: string) => IAccountBannedEmailCopy
> = {
    [ENUM_MESSAGE_LANGUAGE.EN]: homeName => ({
        subject: 'Your account is suspended',
        heading: 'Your account is suspended',
        greeting: name => (name ? `Hi ${name},` : 'Hi,'),
        intro: `An administrator has suspended your ${homeName} account, so you cannot sign in until it is restored.`,
        appeal: 'If you believe this is a mistake, contact us.',
        support: 'Questions? Write to',
        signOff: `The ${homeName} team`,
    }),
    [ENUM_MESSAGE_LANGUAGE.VI]: homeName => ({
        subject: 'Tài khoản của bạn đã bị tạm ngưng',
        heading: 'Tài khoản của bạn đã bị tạm ngưng',
        greeting: name => (name ? `Chào ${name},` : 'Chào bạn,'),
        intro: `Quản trị viên đã tạm ngưng tài khoản ${homeName} của bạn, nên bạn không thể đăng nhập cho đến khi tài khoản được phục hồi.`,
        appeal: 'Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ với chúng tôi.',
        support: 'Cần hỗ trợ? Hãy gửi email tới',
        signOff: `Đội ngũ ${homeName}`,
    }),
};

/** The suspension notice's wording, English when the language is unknown. */
export const accountBannedEmailCopy = (
    language: string | undefined,
    homeName: string
): IAccountBannedEmailCopy =>
    (COPY[language as ENUM_MESSAGE_LANGUAGE] ?? COPY[ENUM_MESSAGE_LANGUAGE.EN])(
        homeName
    );
