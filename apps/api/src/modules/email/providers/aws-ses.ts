import { GetTemplateCommandOutput } from '@aws-sdk/client-ses';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { title } from 'case';
import { readFileSync } from 'fs';
import { join } from 'path';
import { HelperDateService } from 'src/common/helper/services/helper.date.service';
import { AwsSESService } from 'src/modules/aws/services/aws.ses.service';
import { EmailCreateDto } from 'src/modules/email/dtos/email.create.dto';
import { EmailMobileNumberVerifiedDto } from 'src/modules/email/dtos/email.mobile-number-verified.dto';
import { EmailResetPasswordDto } from 'src/modules/email/dtos/email.reset-password.dto';
import { EmailSendDto } from 'src/modules/email/dtos/email.send.dto';
import { EmailTempPasswordDto } from 'src/modules/email/dtos/email.temp-password.dto';
import { EmailVerificationDto } from 'src/modules/email/dtos/email.verification.dto';
import { EmailVerifiedDto } from 'src/modules/email/dtos/email.verified.dto';
import { ENUM_SEND_EMAIL_PROCESS } from 'src/modules/email/enums/email.enum';
import { IEmailService } from 'src/modules/email/interfaces/email.service.interface';
import { EmailAccountBlockedDto } from '../dtos/email.account-blocked.dto';
import { EmailInvitationToWorkspaceDto } from '../dtos/email.invite-to-workspace.dto';
import { EmailLowTokenBalanceDto } from '../dtos/email.low-token-balance.dto';
import { EmailHandoffDto } from '../dtos/email.handoff.dto';
import { EmailMemberJoinedDto } from '../dtos/email.member-joined.dto';
import { EmailMfaChangedDto } from '../dtos/email.mfa-changed.dto';
import { EmailOnboardedDto } from '../dtos/email.onboarded.dto';
import { EmailPaymentFailedDto } from '../dtos/email.payment-failed.dto';
import { EmailMarketingPostFailedDto } from '../dtos/email.marketing-post-failed.dto';
import { EmailPlanRenewalReminderDto } from '../dtos/email.plan-renewal-reminder.dto';
import { ENUM_MESSAGE_LANGUAGE } from 'src/common/message/enums/message.enum';

@Injectable()
export class AwsSESProvider implements IEmailService {
    private readonly logger = new Logger(AwsSESProvider.name);

    private readonly fromEmail: string;
    private readonly supportEmail: string;

    private readonly homeName: string;
    private readonly homeUrl: string;

    constructor(
        private readonly awsSESService: AwsSESService,
        private readonly helperDateService: HelperDateService,
        private readonly configService: ConfigService
    ) {
        this.fromEmail = this.configService.get<string>('email.fromEmail');
        // Optional (EMAIL_SUPPORT); SES fails to render a template whose
        // variable is missing, so an unset address goes out as "".
        this.supportEmail =
            this.configService.get<string>('email.supportEmail') ?? '';

        this.homeName = this.configService.get<string>('home.name');
        this.homeUrl = this.configService.get<string>('home.url');
    }

    async importChangePassword(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/change-password.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.CHANGE_PASSWORD,
                subject: `Change Password`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getChangePassword(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.CHANGE_PASSWORD,
        });
    }

    async deleteChangePassword(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.CHANGE_PASSWORD,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendChangePassword({ name, email }: EmailSendDto): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.CHANGE_PASSWORD,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async importWelcome(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/welcome.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.WELCOME,
                subject: `Welcome`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getWelcome(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.WELCOME,
        });
    }

    async deleteWelcome(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.WELCOME,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendWelcome({ name, email }: EmailSendDto): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.WELCOME,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    email: title(email),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendOnboarded(
        { name, email }: EmailSendDto,
        { workspaceName, dashboardUrl, language }: EmailOnboardedDto
    ): Promise<boolean> {
        // The SES template has only these two branches, as the Resend copy.
        const lang =
            language === ENUM_MESSAGE_LANGUAGE.VI
                ? ENUM_MESSAGE_LANGUAGE.VI
                : ENUM_MESSAGE_LANGUAGE.EN;
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.ONBOARDED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    workspaceName,
                    dashboardUrl: `${this.homeUrl}${dashboardUrl}`,
                    language: lang,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async importCreate(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/create.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.CREATE,
                subject: `Create`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getCreate(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.CREATE,
        });
    }

    async deleteCreate(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.CREATE,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendCreate(
        { name, email }: EmailSendDto,
        { password: passwordString, passwordExpiredAt }: EmailCreateDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.WELCOME,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    email: title(email),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    password: passwordString,
                    passwordExpiredAt:
                        this.helperDateService.formatToRFC2822(
                            passwordExpiredAt
                        ),
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async importTempPassword(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/temp-password.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.TEMPORARY_PASSWORD,
                subject: `Temporary Password`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getTempPassword(): Promise<GetTemplateCommandOutput> {
        try {
            const template = await this.awsSESService.getTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.TEMPORARY_PASSWORD,
            });

            return template;
        } catch (err: unknown) {
            this.logger.error(err);

            return;
        }
    }

    async deleteTempPassword(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.TEMPORARY_PASSWORD,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendTempPassword(
        { name, email }: EmailSendDto,
        { password: passwordString, passwordExpiredAt }: EmailTempPasswordDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.TEMPORARY_PASSWORD,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    password: passwordString,
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    passwordExpiredAt:
                        this.helperDateService.formatToRFC2822(
                            passwordExpiredAt
                        ),
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async importResetPassword(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/reset-password.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.RESET_PASSWORD,
                subject: `Reset Password`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getResetPassword(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.RESET_PASSWORD,
        });
    }

    async deleteResetPassword(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.RESET_PASSWORD,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendResetPassword(
        { name, email }: EmailSendDto,
        { expiredDate, url }: EmailResetPasswordDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.RESET_PASSWORD,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    // `url` from ResetPasswordService is already the
                    // absolute `${home.url}/reset-password?token=...` link —
                    // pass it through unchanged (as resend.ts does), don't
                    // prefix it with homeUrl again.
                    url,
                    expiredDate:
                        this.helperDateService.formatToIsoDate(expiredDate),
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async importVerification(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/email-verification.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.VERIFICATION,
                subject: `Email Verification`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getVerification(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.VERIFICATION,
        });
    }

    async deleteVerification(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.VERIFICATION,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendVerification(
        { name, email }: EmailSendDto,
        { expiredAt, reference, otp }: EmailVerificationDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.VERIFICATION,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    expiredAt:
                        this.helperDateService.formatToIsoDate(expiredAt),
                    otp,
                    reference,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async importEmailVerified(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/email-verified.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.EMAIL_VERIFIED,
                subject: `Email Verified`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getEmailVerified(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.EMAIL_VERIFIED,
        });
    }

    async deleteEmailVerified(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.EMAIL_VERIFIED,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendEmailVerified(
        { name, email }: EmailSendDto,
        { reference }: EmailVerifiedDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.EMAIL_VERIFIED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    reference,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async importMobileNumberVerified(): Promise<boolean> {
        try {
            const templatePath = join(
                process.cwd(),
                'src/templates/mobile-number-verified.template.hbs'
            );

            await this.awsSESService.createTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.MOBILE_NUMBER_VERIFIED,
                subject: `MobileNumber Verified`,
                htmlBody: readFileSync(templatePath, 'utf8'),
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async getMobileNumberVerified(): Promise<GetTemplateCommandOutput> {
        return this.awsSESService.getTemplate({
            name: ENUM_SEND_EMAIL_PROCESS.MOBILE_NUMBER_VERIFIED,
        });
    }

    async deleteMobileNumberVerified(): Promise<boolean> {
        try {
            await this.awsSESService.deleteTemplate({
                name: ENUM_SEND_EMAIL_PROCESS.MOBILE_NUMBER_VERIFIED,
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendMobileNumberVerified(
        { name, email }: EmailSendDto,
        { reference, mobileNumber }: EmailMobileNumberVerifiedDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.MOBILE_NUMBER_VERIFIED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    reference,
                    mobileNumber,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);

            return false;
        }
    }

    async sendInvitationToWorkSpace(
        { email }: EmailSendDto,
        {
            invitationLink,
            workspaceName,
            inviterName,
            expiresAt,
            language,
        }: EmailInvitationToWorkspaceDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.INVITE_TO_WORKSPACE,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    invitationLink,
                    workspaceName,
                    inviterName,
                    expiresAt,
                    language,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendAccountBlocked(
        { name, email }: EmailSendDto,
        { accountName, reconnectUrl }: EmailAccountBlockedDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BLOCKED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    accountName,
                    reconnectUrl: `${this.homeUrl}${reconnectUrl}`,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendHandoff(
        { name, email }: EmailSendDto,
        {
            chatbotName,
            workspaceName,
            reason,
            tagName,
            conversationUrl,
            brief,
        }: EmailHandoffDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.HANDOFF,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    chatbotName,
                    workspaceName,
                    reason,
                    tagName: tagName ?? '',
                    conversationUrl: `${this.homeUrl}${conversationUrl}`,
                    // The SES template lives in AWS: `{{#if brief}}` shows it.
                    ...(brief ? { brief } : {}),
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendMemberJoined(
        { name, email }: EmailSendDto,
        {
            memberName,
            memberEmail,
            workspaceName,
            membersUrl,
        }: EmailMemberJoinedDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.MEMBER_JOINED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    memberName,
                    memberEmail,
                    workspaceName,
                    membersUrl: `${this.homeUrl}${membersUrl}`,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendAccountBanned({ name, email }: EmailSendDto): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BANNED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendLowTokenBalance(
        { name, email }: EmailSendDto,
        {
            workspaceName,
            usedPercent,
            periodEnd,
            usageUrl,
            language,
        }: EmailLowTokenBalanceDto
    ): Promise<boolean> {
        // The SES template has only these two branches, as the Resend copy.
        const lang =
            language === ENUM_MESSAGE_LANGUAGE.VI
                ? ENUM_MESSAGE_LANGUAGE.VI
                : ENUM_MESSAGE_LANGUAGE.EN;
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.LOW_TOKEN_BALANCE,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail,
                    homeUrl: this.homeUrl,
                    workspaceName,
                    usedPercent,
                    periodEnd: this.helperDateService.formatToReadable(
                        periodEnd,
                        lang
                    ),
                    usageUrl: `${this.homeUrl}${usageUrl}`,
                    language: lang,
                },
            });

            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendMfaChanged(
        { name, email }: EmailSendDto,
        { enabled }: EmailMfaChangedDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.MFA_CHANGED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    enabled,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendPaymentFailed(
        { name, email }: EmailSendDto,
        {
            workspaceName,
            graceEndsAt,
            billingUrl,
            reminder = false,
            language,
        }: EmailPaymentFailedDto
    ): Promise<boolean> {
        // The SES template has only these two branches, as the Resend copy.
        const lang =
            language === ENUM_MESSAGE_LANGUAGE.VI
                ? ENUM_MESSAGE_LANGUAGE.VI
                : ENUM_MESSAGE_LANGUAGE.EN;
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.PAYMENT_FAILED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    workspaceName,
                    graceEndsAt: this.helperDateService.formatToReadable(
                        graceEndsAt,
                        lang
                    ),
                    billingUrl: `${this.homeUrl}${billingUrl}`,
                    reminder,
                    language: lang,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendPlanRenewalReminder(
        { name, email }: EmailSendDto,
        {
            workspaceName,
            planName,
            periodEnd,
            billingUrl,
            language,
        }: EmailPlanRenewalReminderDto
    ): Promise<boolean> {
        const lang =
            language === ENUM_MESSAGE_LANGUAGE.VI
                ? ENUM_MESSAGE_LANGUAGE.VI
                : ENUM_MESSAGE_LANGUAGE.EN;
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.PLAN_RENEWAL_REMINDER,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    workspaceName,
                    planName,
                    periodEnd: this.helperDateService.formatToReadable(
                        periodEnd,
                        lang
                    ),
                    billingUrl: `${this.homeUrl}${billingUrl}`,
                    language: lang,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }

    async sendMarketingPostFailed(
        { name, email }: EmailSendDto,
        { accounts, postText, postsUrl, language }: EmailMarketingPostFailedDto
    ): Promise<boolean> {
        try {
            await this.awsSESService.send({
                templateName: ENUM_SEND_EMAIL_PROCESS.MARKETING_POST_FAILED,
                recipients: [email],
                sender: this.fromEmail,
                templateData: {
                    homeName: this.homeName,
                    name: title(name),
                    supportEmail: this.supportEmail ?? '',
                    homeUrl: this.homeUrl,
                    accounts,
                    postText,
                    postsUrl: `${this.homeUrl}${postsUrl}`,
                    language:
                        language === ENUM_MESSAGE_LANGUAGE.VI
                            ? ENUM_MESSAGE_LANGUAGE.VI
                            : ENUM_MESSAGE_LANGUAGE.EN,
                },
            });
            return true;
        } catch (err: unknown) {
            this.logger.error(err);
            return false;
        }
    }
}
