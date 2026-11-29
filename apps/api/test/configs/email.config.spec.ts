import emailConfig from 'src/configs/email.config';

describe('email config', () => {
    const env = process.env;

    beforeEach(() => {
        process.env = { ...env };
        delete process.env.EMAIL_FROM;
        delete process.env.EMAIL_FROM_NOTIFICATION;
    });

    afterAll(() => {
        process.env = env;
    });

    it('sends notifications from EMAIL_FROM when EMAIL_FROM_NOTIFICATION is unset', () => {
        process.env.EMAIL_FROM = 'Bot <bot@example.com>';

        const config = emailConfig();

        expect(config.notificationFromEmail).toBe('Bot <bot@example.com>');
        expect(config.fromEmail).toBe('Bot <bot@example.com>');
    });

    it('uses EMAIL_FROM_NOTIFICATION when set', () => {
        process.env.EMAIL_FROM = 'Bot <bot@example.com>';
        process.env.EMAIL_FROM_NOTIFICATION = 'Alerts <alerts@example.com>';

        expect(emailConfig().notificationFromEmail).toBe(
            'Alerts <alerts@example.com>'
        );
    });
});
