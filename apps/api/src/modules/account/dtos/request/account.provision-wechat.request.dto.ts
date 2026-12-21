import { ApiProperty } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsString,
    Length,
    Matches,
    MaxLength,
} from 'class-validator';

/** The developer settings of a verified WeChat Official Account. */
export class AccountProvisionWechatRequestDto {
    @ApiProperty({
        description: 'Name shown for this channel in Ecbot',
        example: 'Moc WeChat',
        required: true,
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(255)
    name: string;

    @ApiProperty({
        description: 'Developer ID (AppID) of the Official Account',
        example: 'wx1234567890abcdef',
        required: true,
    })
    @IsNotEmpty()
    @Matches(/^wx[0-9a-f]{16}$/)
    appId: string;

    @ApiProperty({
        description: 'Developer password (AppSecret) of the Official Account',
        example: '0123456789abcdef0123456789abcdef',
        required: true,
    })
    @IsNotEmpty()
    @IsString()
    @MaxLength(128)
    appSecret: string;

    @ApiProperty({
        description:
            'EncodingAESKey from the server settings (43 letters and digits), used in safe mode',
        example: 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG',
        required: true,
    })
    @Length(43, 43)
    @Matches(/^[A-Za-z0-9]+$/)
    encodingAesKey: string;
}
