import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Chờ bạn conversations of one channel or one agent. */
export class ConversationWaitingCountResponseDto {
    @Expose()
    @ApiProperty({
        description: 'The channel (account) or agent (chatbot) id',
        format: 'uuid',
    })
    id: string;

    @Expose()
    @ApiProperty({
        description: 'Conversations with the bot off, waiting for a person',
        example: 3,
    })
    waiting: number;
}
