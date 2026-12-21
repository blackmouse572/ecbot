import { ApiProperty } from '@nestjs/swagger';

/** What the shop pastes into the Official Account's server settings. */
export class AccountWechatServerConfigResponseDto {
    @ApiProperty({
        description: 'Account id',
        example: '820a8918-85e4-4582-8185-c2c3611d5ab8',
        required: true,
    })
    id: string;

    @ApiProperty({
        description: 'Server URL (服务器地址) WeChat sends messages to',
        example:
            'https://api.ecbot.dev/api/v1/public/webhooks/wechat/wx1234567890abcdef',
        required: true,
    })
    serverUrl: string;

    @ApiProperty({
        description: 'Token (令牌) for the server settings',
        example: 'fLqpaHJMpm6taTdL6MA6jtt6ZIX9Un8g',
        required: true,
    })
    token: string;

    @ApiProperty({
        description:
            'Addresses to add to the IP whitelist (IP白名单); empty when not configured',
        example: ['34.87.1.2'],
        required: true,
        isArray: true,
        type: String,
    })
    egressIps: string[];
}
