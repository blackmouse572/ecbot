import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AccountChooseTelegramPostChatRequestDto {
    @ApiProperty({
        description:
            'One of telegramPostChats: a channel the bot is an admin of, with the right to post',
        example: '-1001234567890',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(32)
    chatId: string;
}
