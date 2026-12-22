import { ApiProperty } from '@nestjs/swagger';

/** What the shop needs before connecting a WeChat Official Account. */
export class AccountWechatSetupResponseDto {
    @ApiProperty({
        description:
            'Addresses to add to the IP whitelist (IP白名单) before connecting; empty when not configured',
        example: ['34.87.1.2'],
        required: true,
        isArray: true,
        type: String,
    })
    egressIps: string[];
}
