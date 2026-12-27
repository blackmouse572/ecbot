import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** What the sign-in and setup pages need before anyone is signed in. */
export class InstanceResponseDto {
    @ApiProperty({
        required: true,
        description:
            'Self-hosted server with no account yet: the app sends everyone to /setup',
    })
    @Expose()
    setupRequired: boolean;

    @ApiProperty({
        required: true,
        description:
            'Anyone can create an account (false: invited people only)',
    })
    @Expose()
    signUpOpen: boolean;

    @ApiProperty({
        required: true,
        description:
            'The server can send email (verification codes, password resets)',
    })
    @Expose()
    emailEnabled: boolean;
}
