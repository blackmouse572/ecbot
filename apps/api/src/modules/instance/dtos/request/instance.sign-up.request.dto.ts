import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class InstanceSignUpRequestDto {
    @ApiProperty({
        required: true,
        example: false,
        description: 'Let anyone create an account, or only invited people',
    })
    @IsBoolean()
    open: boolean;
}
