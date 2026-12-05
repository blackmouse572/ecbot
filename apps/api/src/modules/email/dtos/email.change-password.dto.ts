import { PickType } from '@nestjs/swagger';
import { EmailVerificationDto } from 'src/modules/email/dtos/email.verification.dto';

export class EmailChangePasswordDto extends PickType(EmailVerificationDto, [
    'language',
] as const) {}
