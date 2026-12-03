import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** A Telegram channel the bot can post Bài đăng in. */
export class AccountTelegramPostChatResponseDto {
    @Expose()
    @ApiProperty({ example: '-1001234567890' })
    id: string;

    @Expose()
    @ApiPropertyOptional({ example: 'Lumi Deals' })
    title?: string;

    @Expose()
    @ApiPropertyOptional({
        description: "A public channel's @username",
        example: 'lumideals',
    })
    username?: string;
}
