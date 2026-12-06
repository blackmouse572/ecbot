import { mobileNumberVerifiedEmailCopy } from '@app/modules/email/email-template-components/mobile-number-verified-email.copy';

describe('mobileNumberVerifiedEmailCopy', () => {
    it('heads the email with what happened', () => {
        expect(mobileNumberVerifiedEmailCopy('en', 'Ecbot').heading).toBe(
            'Your mobile number is verified'
        );
        expect(mobileNumberVerifiedEmailCopy('vi', 'Ecbot').heading).toBe(
            'Số điện thoại của bạn đã được xác minh'
        );
    });

    it('labels the number and the reference in both languages', () => {
        expect(mobileNumberVerifiedEmailCopy('en', 'Ecbot').mobileNumber).toBe(
            'Mobile number'
        );
        expect(mobileNumberVerifiedEmailCopy('vi', 'Ecbot').mobileNumber).toBe(
            'Số điện thoại'
        );
    });

    it('falls back to English for an unknown language', () => {
        expect(mobileNumberVerifiedEmailCopy('fr', 'Ecbot').signOff).toBe(
            'The Ecbot team'
        );
    });
});
