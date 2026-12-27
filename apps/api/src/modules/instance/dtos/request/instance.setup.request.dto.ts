import { ApiProperty, PickType } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { AuthSignUpRequestDto } from 'src/modules/auth/dtos/request/auth.sign-up.request.dto';

export class InstanceSetupRequestDto extends PickType(AuthSignUpRequestDto, [
    'email',
    'name',
    'password',
] as const) {
    @ApiProperty({
        required: true,
        example: false,
        description: 'Let anyone create an account, or only invited people',
    })
    @IsBoolean()
    signUpOpen: boolean;
}
