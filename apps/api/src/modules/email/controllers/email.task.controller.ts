import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiKeyCloudTasksProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { Response } from 'src/common/response/decorators/response.decorator';
import { IResponse } from 'src/common/response/interfaces/response.interface';
import { EmailTaskHandleDoc } from 'src/modules/email/docs/email.task.doc';
import { EmailTaskDto } from 'src/modules/email/dtos/email.task.dto';
import { ENUM_SEND_EMAIL_PROCESS } from 'src/modules/email/enums/email.enum';
import { EmailService } from 'src/modules/email/services/email.service';
import { AccountService } from 'src/modules/account/services/account.service';
import { EmailWelcomeDto } from 'src/modules/email/dtos/email.welcome.dto';
import { EmailOnboardedDto } from 'src/modules/email/dtos/email.onboarded.dto';

@ApiTags('modules.tasks.email')
@Controller({ version: '1', path: '/tasks' })
export class EmailTaskController {
    constructor(
        private readonly emailService: EmailService,
        private readonly accountService: AccountService
    ) {}

    @EmailTaskHandleDoc()
    @Response('email.task.processed')
    @ApiKeyCloudTasksProtected()
    @Post('/email')
    async handle(@Body() dto: EmailTaskDto): Promise<IResponse> {
        switch (dto.jobName) {
            case ENUM_SEND_EMAIL_PROCESS.WELCOME:
                await this.sendWelcomeUnlessConnected(dto);
                break;
            case ENUM_SEND_EMAIL_PROCESS.ONBOARDED:
                await this.emailService.sendOnboarded(
                    dto.send,
                    dto.data as EmailOnboardedDto
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.CHANGE_PASSWORD:
                await this.emailService.sendChangePassword(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.TEMPORARY_PASSWORD:
                await this.emailService.sendTempPassword(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.CREATE:
                await this.emailService.sendCreate(dto.send, dto.data as any);
                break;
            case ENUM_SEND_EMAIL_PROCESS.RESET_PASSWORD:
                await this.emailService.sendResetPassword(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.VERIFICATION:
                await this.emailService.sendVerification(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.EMAIL_VERIFIED:
                await this.emailService.sendEmailVerified(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.MOBILE_NUMBER_VERIFIED:
                await this.emailService.sendMobileNumberVerified(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.INVITE_TO_WORKSPACE:
                await this.emailService.sendInvitationToWorkSpace(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BLOCKED:
                await this.emailService.sendAccountBlocked(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.ACCOUNT_BANNED:
                await this.emailService.sendAccountBanned(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.HANDOFF:
                await this.emailService.sendHandoff(dto.send, dto.data as any);
                break;
            case ENUM_SEND_EMAIL_PROCESS.MEMBER_JOINED:
                await this.emailService.sendMemberJoined(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.MFA_CHANGED:
                await this.emailService.sendMfaChanged(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.PAYMENT_FAILED:
                await this.emailService.sendPaymentFailed(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.PLAN_RENEWAL_REMINDER:
                await this.emailService.sendPlanRenewalReminder(
                    dto.send,
                    dto.data as any
                );
                break;
            case ENUM_SEND_EMAIL_PROCESS.MARKETING_POST_FAILED:
                await this.emailService.sendMarketingPostFailed(
                    dto.send,
                    dto.data as any
                );
                break;
        }

        return {};
    }

    // The welcome email nudges a shop to connect a channel, so it is pointless
    // once the shop has done it.
    private async sendWelcomeUnlessConnected(dto: EmailTaskDto): Promise<void> {
        const data = dto.data as EmailWelcomeDto | undefined;
        if (
            data?.userId &&
            (await this.accountService.hasChannelInUserWorkspaces(data.userId))
        ) {
            return;
        }
        await this.emailService.sendWelcome(dto.send, data);
    }
}
