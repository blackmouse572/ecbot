import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';
import { ACCOUNT_PICKABLE_PLATFORMS } from '../../constants/account.constant';
import { ENUM_ACCOUNT_TYPE } from '../../enums/account.enum';

export class AccountLinkPreviewRequestDto {
    @ApiProperty({ description: 'OAuth code from the platform sign-in' })
    @IsString()
    @IsNotEmpty()
    code: string;

    @ApiProperty({
        enum: ACCOUNT_PICKABLE_PLATFORMS,
        example: ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
    })
    @IsIn(ACCOUNT_PICKABLE_PLATFORMS)
    platform: ENUM_ACCOUNT_TYPE;
}
