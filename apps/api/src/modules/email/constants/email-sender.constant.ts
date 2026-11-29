import { EmailSubject } from '../enum/email-subject.enum';

/**
 * Emails that get someone into an account: sent from EMAIL_FROM (onboarding).
 * Every other email is about an account that already exists and is sent from
 * EMAIL_FROM_NOTIFICATION.
 */
export const ONBOARDING_EMAIL_SUBJECTS: ReadonlySet<EmailSubject> = new Set([
    EmailSubject.Welcome,
    EmailSubject.CreateAccount,
    EmailSubject.TempPassword,
    EmailSubject.ResetPassword,
    EmailSubject.EmailVerification,
    EmailSubject.EmailVerified,
    EmailSubject.MobileNumberVerified,
    EmailSubject.InviteToWorkSpace,
]);
