import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

export interface IChangePasswordEmailCopy {
    subject: string;
    heading: string;
    greeting: (name?: string) => string;
    intro: string;
    warning: string;
    support: string;
    signOff: string;
}

const COPY: Record<
    ENUM_MESSAGE_LANGUAGE,
    (homeName: string) => IChangePasswordEmailCopy
> = {
    [ENUM_MESSAGE_LANGUAGE.EN]: homeName => ({
        subject: 'Your password was changed',
        heading: 'Your password was changed',
        greeting: name => (name ? `Hi ${name},` : 'Hi,'),
        intro: `Your ${homeName} password was just changed. Sign in with the new password from now on.`,
        warning:
            'If you did not change it, reset your password right away and contact us.',
        support: 'Questions? Write to',
        signOff: `The ${homeName} team`,
    }),
    [ENUM_MESSAGE_LANGUAGE.VI]: homeName => ({
        subject: 'Mật khẩu của bạn đã được thay đổi',
        heading: 'Mật khẩu của bạn đã được thay đổi',
        greeting: name => (name ? `Chào ${name},` : 'Chào bạn,'),
        intro: `Mật khẩu ${homeName} của bạn vừa được thay đổi. Từ giờ, hãy đăng nhập bằng mật khẩu mới.`,
        warning:
            'Nếu bạn không thay đổi mật khẩu, hãy đặt lại mật khẩu ngay và liên hệ với chúng tôi.',
        support: 'Cần hỗ trợ? Hãy gửi email tới',
        signOff: `Đội ngũ ${homeName}`,
    }),
};

/** The change-password notice's wording, English when the language is unknown. */
export const changePasswordEmailCopy = (
    language: string | undefined,
    homeName: string
): IChangePasswordEmailCopy =>
    (COPY[language as ENUM_MESSAGE_LANGUAGE] ?? COPY[ENUM_MESSAGE_LANGUAGE.EN])(
        homeName
    );
