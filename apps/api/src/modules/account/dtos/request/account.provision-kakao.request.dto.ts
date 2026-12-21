import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AccountProvisionKakaoRequestDto {
    @ApiProperty({
        description: 'Name shown for this channel in Ecbot',
        example: 'Moc KakaoTalk',
        required: true,
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(255)
    name: string;
}
