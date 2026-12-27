import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Settings › Máy chủ này: the sign-up switch and what is set up. */
export class InstanceAdminResponseDto {
    @ApiProperty({ required: true })
    @Expose()
    signUpOpen: boolean;

    @ApiProperty({ required: true, description: 'File storage is configured' })
    @Expose()
    storageEnabled: boolean;

    @ApiProperty({ required: true, description: 'Email sending is configured' })
    @Expose()
    emailEnabled: boolean;

    @ApiProperty({
        required: true,
        description: 'Cloudflare Turnstile protects sign-up',
    })
    @Expose()
    turnstileEnabled: boolean;
}
