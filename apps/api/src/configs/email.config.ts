import { registerAs } from '@nestjs/config';

export default registerAs('email', (): Record<string, any> => ({
    // Sign-up, sign-in and invitation emails.
    fromEmail: process.env.EMAIL_FROM || 'Ecbot <onboarding@ecbot.dev>',
    // Alerts, security notices and billing. Falls back to EMAIL_FROM so a
    // self-hosted install with one verified sender keeps working.
    notificationFromEmail:
        process.env.EMAIL_FROM_NOTIFICATION ||
        process.env.EMAIL_FROM ||
        'Ecbot <notification@ecbot.dev>',
    // Unset: emails leave the support line out rather than show a
    // placeholder address.
    supportEmail: process.env.EMAIL_SUPPORT || undefined,
}));
