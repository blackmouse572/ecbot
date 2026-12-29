import { GetTemplateCommandOutput } from '@aws-sdk/client-ses';
import { EmailMobileNumberVerifiedDto } from 'src/modules/email/dtos/email.mobile-number-verified.dto';
import { EmailResetPasswordDto } from 'src/modules/email/dtos/email.reset-password.dto';
import { EmailSendDto } from 'src/modules/email/dtos/email.send.dto';
import { EmailWelcomeDto } from 'src/modules/email/dtos/email.welcome.dto';
import { EmailOnboardedDto } from 'src/modules/email/dtos/email.onboarded.dto';
import { EmailTempPasswordDto } from 'src/modules/email/dtos/email.temp-password.dto';
import { EmailVerificationDto } from 'src/modules/email/dtos/email.verification.dto';
import { EmailChangePasswordDto } from 'src/modules/email/dtos/email.change-password.dto';
import { EmailAccountBannedDto } from 'src/modules/email/dtos/email.account-banned.dto';
import { EmailVerifiedDto } from 'src/modules/email/dtos/email.verified.dto';
import { EmailAccountBlockedDto } from '../dtos/email.account-blocked.dto';
import { EmailInvitationToWorkspaceDto } from '../dtos/email.invite-to-workspace.dto';
import { EmailLowTokenBalanceDto } from '../dtos/email.low-token-balance.dto';
import { EmailHandoffDto } from '../dtos/email.handoff.dto';
import { EmailMemberJoinedDto } from '../dtos/email.member-joined.dto';
import { EmailMfaChangedDto } from '../dtos/email.mfa-changed.dto';
import { EmailPaymentFailedDto } from '../dtos/email.payment-failed.dto';
import { EmailPlanRenewalReminderDto } from '../dtos/email.plan-renewal-reminder.dto';
import { EmailMarketingPostFailedDto } from '../dtos/email.marketing-post-failed.dto';

export interface IEmailService {
    importChangePassword(): Promise<boolean>;
    getChangePassword(): Promise<GetTemplateCommandOutput>;
    deleteChangePassword(): Promise<boolean>;
    sendChangePassword(
        { name, email }: EmailSendDto,
        changePasswordDto?: EmailChangePasswordDto
    ): Promise<boolean>;
    importWelcome(): Promise<boolean>;
    getWelcome(): Promise<GetTemplateCommandOutput>;
    deleteWelcome(): Promise<boolean>;
    sendWelcome(
        { name, email }: EmailSendDto,
        welcomeDto?: EmailWelcomeDto
    ): Promise<boolean>;
    sendOnboarded(dto: EmailSendDto, data: EmailOnboardedDto): Promise<boolean>;
    importCreate(): Promise<boolean>;
    getCreate(): Promise<GetTemplateCommandOutput>;
    deleteCreate(): Promise<boolean>;
    sendCreate(
        { name, email }: EmailSendDto,
        { password, passwordExpiredAt }: EmailTempPasswordDto
    ): Promise<boolean>;
    importTempPassword(): Promise<boolean>;
    getTempPassword(): Promise<GetTemplateCommandOutput>;
    deleteTempPassword(): Promise<boolean>;
    sendTempPassword(
        { name, email }: EmailSendDto,
        { password, passwordExpiredAt }: EmailTempPasswordDto
    ): Promise<boolean>;
    importResetPassword(): Promise<boolean>;
    getResetPassword(): Promise<GetTemplateCommandOutput>;
    deleteResetPassword(): Promise<boolean>;
    sendResetPassword(
        { name, email }: EmailSendDto,
        { expiredDate, url }: EmailResetPasswordDto
    ): Promise<boolean>;
    importVerification(): Promise<boolean>;
    getVerification(): Promise<GetTemplateCommandOutput>;
    deleteVerification(): Promise<boolean>;
    sendVerification(
        { name, email }: EmailSendDto,
        { expiredAt, reference, otp }: EmailVerificationDto
    ): Promise<boolean>;
    importEmailVerified(): Promise<boolean>;
    getEmailVerified(): Promise<GetTemplateCommandOutput>;
    deleteEmailVerified(): Promise<boolean>;
    sendEmailVerified(
        { name, email }: EmailSendDto,
        { reference }: EmailVerifiedDto
    ): Promise<boolean>;
    importMobileNumberVerified(): Promise<boolean>;
    getMobileNumberVerified(): Promise<GetTemplateCommandOutput>;
    deleteMobileNumberVerified(): Promise<boolean>;
    sendMobileNumberVerified(
        { name, email }: EmailSendDto,
        { reference, mobileNumber }: EmailMobileNumberVerifiedDto
    ): Promise<boolean>;
    sendInvitationToWorkSpace(
        dto: EmailSendDto,
        invitationData: EmailInvitationToWorkspaceDto
    ): Promise<boolean>;
    sendAccountBlocked(
        dto: EmailSendDto,
        data: EmailAccountBlockedDto
    ): Promise<boolean>;
    sendAccountBanned(
        dto: EmailSendDto,
        accountBannedDto?: EmailAccountBannedDto
    ): Promise<boolean>;
    sendLowTokenBalance(
        dto: EmailSendDto,
        data: EmailLowTokenBalanceDto
    ): Promise<boolean>;
    sendHandoff(dto: EmailSendDto, data: EmailHandoffDto): Promise<boolean>;
    sendMemberJoined(
        dto: EmailSendDto,
        data: EmailMemberJoinedDto
    ): Promise<boolean>;
    sendMfaChanged(
        dto: EmailSendDto,
        data: EmailMfaChangedDto
    ): Promise<boolean>;
    sendPaymentFailed(
        dto: EmailSendDto,
        data: EmailPaymentFailedDto
    ): Promise<boolean>;
    sendPlanRenewalReminder(
        dto: EmailSendDto,
        data: EmailPlanRenewalReminderDto
    ): Promise<boolean>;

    sendMarketingPostFailed(
        dto: EmailSendDto,
        data: EmailMarketingPostFailedDto
    ): Promise<boolean>;
}
