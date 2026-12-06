import { changePasswordEmailCopy } from '@app/modules/email/email-template-components/change-password-email.copy';

describe('changePasswordEmailCopy', () => {
    it('greets with a space before the name', () => {
        expect(changePasswordEmailCopy('en', 'Ecbot').greeting('Linh')).toBe(
            'Hi Linh,'
        );
    });

    it('writes Vietnamese for vi', () => {
        const copy = changePasswordEmailCopy('vi', 'Ecbot');

        expect(copy.heading).toBe('Mật khẩu của bạn đã được thay đổi');
        expect(copy.signOff).toBe('Đội ngũ Ecbot');
    });

    it('falls back to English for an unknown language', () => {
        expect(changePasswordEmailCopy('fr', 'Ecbot').subject).toBe(
            'Your password was changed'
        );
    });

    it('names the account in the intro', () => {
        expect(changePasswordEmailCopy('en', 'Ecbot').intro).toContain('Ecbot');
    });
});
