import { onboardedEmailCopy } from '@app/modules/email/email-template-components/onboarded-email.copy';

describe('onboardedEmailCopy', () => {
    it('writes Vietnamese for vi, naming the shop and the three first steps', () => {
        const copy = onboardedEmailCopy('vi', 'Ecbot');

        expect(copy.subject('Spa Hoa Xinh')).toBe(
            'Chào mừng đến Ecbot, Spa Hoa Xinh đã sẵn sàng'
        );
        expect(copy.greeting('Lan')).toBe('Chào Lan,');
        expect(copy.steps.map(step => step.title)).toEqual([
            'Tạo agent đầu tiên',
            'Nối fanpage',
            'Nhắn thử',
        ]);
        expect(copy.feedbackItems.map(item => item.title)).toEqual([
            'Báo lỗi',
            'Đề xuất tính năng',
        ]);
        expect(copy.feedbackImage).toBe('email/help-menu-vi.jpg');
    });

    it('falls back to English for an unknown language', () => {
        const copy = onboardedEmailCopy('fr', 'Ecbot');

        expect(copy.subject('Willow Spa')).toBe(
            'Welcome to Ecbot, Willow Spa is ready'
        );
        expect(copy.greeting()).toBe('Hi,');
        expect(copy.feedbackImage).toBe('email/help-menu-en.jpg');
    });

    // Marketing rule: no setup-time numbers until a timed recording backs one.
    it('promises no setup time', () => {
        for (const language of ['vi', 'en']) {
            const copy = onboardedEmailCopy(language, 'Ecbot');
            const text = [
                copy.preview,
                copy.intro('Shop'),
                ...copy.steps.map(step => step.detail),
            ].join(' ');

            expect(text).not.toMatch(/\d+\s*(phút|minutes?)/i);
        }
    });
});
