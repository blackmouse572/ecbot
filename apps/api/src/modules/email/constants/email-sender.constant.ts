import { EmailSubject } from '../enum/email-subject.enum';

/**
 * Which sender each email goes out from. `onboarding` (EMAIL_FROM) is for
 * emails that get someone into an account; `notification`
 * (EMAIL_FROM_NOTIFICATION) is for emails about an account that already
 * exists. A Record so a new EmailSubject fails to compile until it is placed.
 */
export const EMAIL_SENDER_BY_SUBJECT: Record<
    EmailSubject,
    'onboarding' | 'notification'
> = {
    [EmailSubject.Welcome]: 'onboarding',
    [EmailSubject.Onboarded]: 'onboarding',
    [EmailSubject.CreateAccount]: 'onboarding',
    [EmailSubject.TempPassword]: 'onboarding',
    [EmailSubject.ResetPassword]: 'onboarding',
    [EmailSubject.EmailVerification]: 'onboarding',
    [EmailSubject.EmailVerified]: 'onboarding',
    [EmailSubject.MobileNumberVerified]: 'onboarding',
    [EmailSubject.InviteToWorkSpace]: 'onboarding',
    [EmailSubject.ChangePassword]: 'notification',
    [EmailSubject.AccountBlocked]: 'notification',
    [EmailSubject.AccountBanned]: 'notification',
    [EmailSubject.LowTokenBalance]: 'notification',
    [EmailSubject.Handoff]: 'notification',
    [EmailSubject.MemberJoined]: 'notification',
    [EmailSubject.MfaChanged]: 'notification',
    [EmailSubject.PaymentFailed]: 'notification',
    [EmailSubject.PlanRenewalReminder]: 'notification',
    [EmailSubject.MarketingPostFailed]: 'notification',
};
