import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

export interface IMobileNumberVerifiedEmailCopy {
    subject: string;
    heading: string;
    greeting: (name?: string) => string;
    intro: string;
    warning: string;
    mobileNumber: string;
    reference: string;
    support: string;
    signOff: string;
}

const COPY: Record<
    ENUM_MESSAGE_LANGUAGE,
    (homeName: string) => IMobileNumberVerifiedEmailCopy
> = {
    [ENUM_MESSAGE_LANGUAGE.EN]: homeName => ({
        subject: 'Your mobile number is verified',
        heading: 'Your mobile number is verified',
        greeting: name => (name ? `Hi ${name},` : 'Hi,'),
        intro: `The mobile number on your ${homeName} account is now verified.`,
        warning: 'If you did not verify this number, contact us right away.',
        mobileNumber: 'Mobile number',
        reference: 'Reference',
        support: 'Questions? Write to',
        signOff: `The ${homeName} team`,
    }),
    [ENUM_MESSAGE_LANGUAGE.VI]: homeName => ({
        subject: 'Số điện thoại của bạn đã được xác minh',
        heading: 'Số điện thoại của bạn đã được xác minh',
        greeting: name => (name ? `Chào ${name},` : 'Chào bạn,'),
        intro: `Số điện thoại trên tài khoản ${homeName} của bạn đã được xác minh.`,
        warning:
            'Nếu bạn không xác minh số này, hãy liên hệ với chúng tôi ngay.',
        mobileNumber: 'Số điện thoại',
        reference: 'Mã tham chiếu',
        support: 'Cần hỗ trợ? Hãy gửi email tới',
        signOff: `Đội ngũ ${homeName}`,
    }),
};

/** The mobile-number receipt's wording, English when the language is unknown. */
export const mobileNumberVerifiedEmailCopy = (
    language: string | undefined,
    homeName: string
): IMobileNumberVerifiedEmailCopy =>
    (COPY[language as ENUM_MESSAGE_LANGUAGE] ?? COPY[ENUM_MESSAGE_LANGUAGE.EN])(
        homeName
    );
