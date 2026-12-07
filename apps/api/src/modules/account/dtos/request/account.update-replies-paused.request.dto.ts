import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class AccountUpdateRepliesPausedRequestDto {
    @ApiProperty({
        description:
            'true stops the bot answering on this channel; messages still arrive in the inbox',
        example: true,
        required: true,
    })
    @IsBoolean()
    repliesPaused: boolean;
}
