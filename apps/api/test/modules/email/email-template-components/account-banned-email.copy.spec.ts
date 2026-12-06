import { accountBannedEmailCopy } from '@app/modules/email/email-template-components/account-banned-email.copy';

describe('accountBannedEmailCopy', () => {
    it('names the suspension in the subject', () => {
        expect(accountBannedEmailCopy('en', 'Ecbot').subject).toBe(
            'Your account is suspended'
        );
    });

    it('writes Vietnamese for vi', () => {
        const copy = accountBannedEmailCopy('vi', 'Ecbot');

        expect(copy.heading).toBe('Tài khoản của bạn đã bị tạm ngưng');
        expect(copy.signOff).toBe('Đội ngũ Ecbot');
    });

    it('falls back to English for an unknown language', () => {
        expect(accountBannedEmailCopy('fr', 'Ecbot').appeal).toBe(
            'If you believe this is a mistake, contact us.'
        );
    });

    it('greets with a space before the name', () => {
        expect(accountBannedEmailCopy('en', 'Ecbot').greeting('Linh')).toBe(
            'Hi Linh,'
        );
    });
});
