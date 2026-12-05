import { emailVerifiedCopy } from '@app/modules/email/email-template-components/email-verified.copy';

describe('emailVerifiedCopy', () => {
    it('heads the email with what happened', () => {
        expect(emailVerifiedCopy('en', 'Ecbot').heading).toBe(
            'Your email is verified'
        );
        expect(emailVerifiedCopy('vi', 'Ecbot').heading).toBe(
            'Email của bạn đã được xác minh'
        );
    });

    it('greets with a space before the name', () => {
        expect(emailVerifiedCopy('en', 'Ecbot').greeting('Linh')).toBe(
            'Hi Linh,'
        );
    });

    it('writes Vietnamese for vi', () => {
        expect(emailVerifiedCopy('vi', 'Ecbot').signOff).toBe('Đội ngũ Ecbot');
    });

    it('falls back to English for an unknown language', () => {
        expect(emailVerifiedCopy('fr', 'Ecbot').signOff).toBe('The Ecbot team');
    });
});
