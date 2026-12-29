import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

export interface IMarketingPostFailedEmailCopy {
    subject: (accounts: string) => string;
    heading: string;
    greeting: (name?: string) => string;
    intro: (accounts: string) => string;
    next: string;
    action: string;
    support: string;
    signOff: string;
}

const COPY: Record<
    ENUM_MESSAGE_LANGUAGE,
    (homeName: string) => IMarketingPostFailedEmailCopy
> = {
    [ENUM_MESSAGE_LANGUAGE.EN]: homeName => ({
        subject: accounts => `A post didn't go out on ${accounts}`,
        heading: "A post didn't go out",
        greeting: name => (name ? `Hi ${name},` : 'Hi,'),
        intro: accounts => `This post couldn't be posted to ${accounts}:`,
        next: 'Open Posts to see the reason for each account, fix it, then press Try again. Accounts that already have the post are not posted to again.',
        action: 'View failed posts',
        support: 'Questions? Write to',
        signOff: `The ${homeName} team`,
    }),
    [ENUM_MESSAGE_LANGUAGE.VI]: homeName => ({
        subject: accounts => `Bài đăng chưa lên được ${accounts}`,
        heading: 'Một bài đăng chưa lên được',
        greeting: name => (name ? `Chào ${name},` : 'Chào bạn,'),
        intro: accounts => `Bài này chưa đăng được lên ${accounts}:`,
        next: 'Mở Bài đăng để xem lý do ở từng tài khoản, sửa xong thì bấm Thử lại. Tài khoản đã có bài sẽ không bị đăng lại.',
        action: 'Xem bài lỗi',
        support: 'Cần hỗ trợ? Hãy gửi email tới',
        signOff: `Đội ngũ ${homeName}`,
    }),
};

/** The failed-post email's wording, English when the language is unknown. */
export const marketingPostFailedEmailCopy = (
    language: string | undefined,
    homeName: string
): IMarketingPostFailedEmailCopy =>
    (COPY[language as ENUM_MESSAGE_LANGUAGE] ?? COPY[ENUM_MESSAGE_LANGUAGE.EN])(
        homeName
    );
