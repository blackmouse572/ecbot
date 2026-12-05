import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiKeySystemProtected } from '@app/modules/api-key/decorators/api-key.decorator';
import { EmailTaskDto } from 'src/modules/email/dtos/email.task.dto';
import { ENUM_SEND_EMAIL_PROCESS } from 'src/modules/email/enums/email.enum';
import { EmailService } from 'src/modules/email/services/email.service';

@ApiTags('modules.system.tasks')
@Controller({ version: '1', path: '/tasks' })
export class EmailTasksSystemController {
    constructor(private readonly emailService: EmailService) {}

    @Post('/email')
    @ApiKeySystemProtected()
    async handle(@Body() dto: EmailTaskDto): Promise<void> {
        switch (dto.jobName) {
            case ENUM_SEND_EMAIL_PROCESS.WELCOME:
                // Ungated: sign-up enqueues WELCOME on the Cloud Tasks route
                // (EmailTaskController), which skips shops that already have a channel.
                await this.emailService.sendWelcome(dto.send, dto.data as any);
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
        }
    }
}
