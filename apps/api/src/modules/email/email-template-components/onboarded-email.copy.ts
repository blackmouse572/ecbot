import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

interface IOnboardedEmailItem {
    title: string;
    detail: string;
}

export interface IOnboardedEmailCopy {
    subject: (workspaceName: string) => string;
    preview: string;
    heading: string;
    greeting: (name?: string) => string;
    intro: (workspaceName: string) => string;
    steps: IOnboardedEmailItem[];
    action: string;
    feedbackTitle: string;
    feedbackIntro: string;
    /** Path under the app's public folder. */
    feedbackImage: string;
    feedbackImageAlt: string;
    feedbackItems: IOnboardedEmailItem[];
    help: string;
    support: string;
    signOff: string;
}

const COPY: Record<
    ENUM_MESSAGE_LANGUAGE,
    (homeName: string) => IOnboardedEmailCopy
> = {
    [ENUM_MESSAGE_LANGUAGE.EN]: homeName => ({
        subject: workspaceName =>
            `Welcome to ${homeName}, ${workspaceName} is ready`,
        preview: 'Three steps until your AI assistant replies to customers.',
        heading: `Welcome to ${homeName}`,
        greeting: name => (name ? `Hi ${name},` : 'Hi,'),
        intro: workspaceName =>
            `Thanks for setting up ${workspaceName} on ${homeName}. From here, an AI assistant can answer your customers day and night. Three steps left:`,
        steps: [
            {
                title: 'Create your first agent',
                detail: `pick your business type and add a few shop details. ${homeName} drafts the rest.`,
            },
            {
                title: 'Connect your page',
                detail: 'or Zalo, Instagram or your website, so the agent gets customer messages.',
            },
            {
                title: 'Send a test message',
                detail: 'in the test chat to see how the agent replies before you turn it on.',
            },
        ],
        action: 'Open your dashboard',
        feedbackTitle: 'Found a bug or want a feature?',
        feedbackIntro:
            'Your feedback makes us better every week. In the app, click the Help (?) icon in the top bar and you will see:',
        feedbackImage: 'email/help-menu-en.jpg',
        feedbackImageAlt:
            "Help menu: What's new, Documentation, Connect your AI, Report a bug, Feature requests",
        feedbackItems: [
            {
                title: 'Report a bug',
                detail: 'tell us what you did and what you expected to happen. You can attach a screenshot.',
            },
            {
                title: 'Feature requests',
                detail: "share a new idea, or vote for someone else's.",
            },
        ],
        help: 'Stuck on a step? Write to us and we will help you through it.',
        support: 'Questions? Write to',
        signOff: `The ${homeName} team`,
    }),
    [ENUM_MESSAGE_LANGUAGE.VI]: homeName => ({
        subject: workspaceName =>
            `Chào mừng đến ${homeName}, ${workspaceName} đã sẵn sàng`,
        preview: '3 bước để trợ lý AI bắt đầu trả lời khách của bạn.',
        heading: `Chào mừng bạn đến ${homeName}`,
        greeting: name => (name ? `Chào ${name},` : 'Chào bạn,'),
        intro: workspaceName =>
            `Cảm ơn bạn đã tạo ${workspaceName} trên ${homeName}. Từ giờ, trợ lý AI có thể trả lời khách thay bạn cả ngày lẫn đêm. Chỉ còn 3 bước:`,
        steps: [
            {
                title: 'Tạo agent đầu tiên',
                detail: `chọn ngành và thêm vài thông tin về shop, ${homeName} viết sẵn phần còn lại.`,
            },
            {
                title: 'Nối fanpage',
                detail: 'hoặc Zalo, Instagram, website để agent nhận tin nhắn của khách.',
            },
            {
                title: 'Nhắn thử',
                detail: 'trong khung chat thử để xem agent trả lời ra sao trước khi bật.',
            },
        ],
        action: 'Mở trang tổng quan',
        feedbackTitle: 'Gặp lỗi hoặc muốn có thêm tính năng?',
        feedbackIntro:
            'Ý kiến của bạn giúp chúng tôi tốt hơn mỗi tuần. Trong ứng dụng, bấm biểu tượng Trợ giúp (?) ở thanh trên cùng, bạn sẽ thấy:',
        feedbackImage: 'email/help-menu-vi.jpg',
        feedbackImageAlt:
            'Menu Trợ giúp: Có gì mới, Tài liệu, Kết nối AI của bạn, Báo lỗi, Đề xuất tính năng',
        feedbackItems: [
            {
                title: 'Báo lỗi',
                detail: 'kể lại bạn đã làm gì và bạn mong điều gì xảy ra. Bạn có thể đính kèm ảnh chụp màn hình.',
            },
            {
                title: 'Đề xuất tính năng',
                detail: 'gửi ý tưởng mới, hoặc bình chọn cho ý tưởng của người khác.',
            },
        ],
        help: 'Kẹt ở bước nào thì bạn cứ gửi email cho mình, mình hỗ trợ.',
        support: 'Cần hỗ trợ? Hãy gửi email tới',
        signOff: `Đội ngũ ${homeName}`,
    }),
};

/** The after-sign-up welcome email's wording, English when the language is unknown. */
export const onboardedEmailCopy = (
    language: string | undefined,
    homeName: string
): IOnboardedEmailCopy =>
    // SAFETY: an unknown language misses the lookup and falls back to English.
    (COPY[language as ENUM_MESSAGE_LANGUAGE] ?? COPY[ENUM_MESSAGE_LANGUAGE.EN])(
        homeName
    );
