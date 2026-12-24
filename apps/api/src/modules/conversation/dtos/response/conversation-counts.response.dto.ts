import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ConversationWaitingCountResponseDto } from './conversation-waiting-count.response.dto';

/** The counts beside Hội thoại's quick filters, channels and agents. */
export class ConversationCountsResponseDto {
    @Expose()
    @ApiProperty({
        description: 'Chờ bạn: conversations with the bot off',
        example: 6,
    })
    waiting: number;

    @Expose()
    @ApiProperty({
        description:
            'Đơn chờ chốt: conversations whose customer has an order waiting to be confirmed. 0 without reading orders.',
        example: 3,
    })
    pendingOrder: number;

    @Expose()
    @ApiProperty({
        description:
            "Thiếu kiến thức: conversations that asked a question the agent couldn't answer. 0 without reading knowledge.",
        example: 3,
    })
    openGap: number;

    @Expose()
    @Type(() => ConversationWaitingCountResponseDto)
    @ApiProperty({
        type: () => [ConversationWaitingCountResponseDto],
        description: 'Chờ bạn per channel, channels with none left out',
    })
    accounts: ConversationWaitingCountResponseDto[];

    @Expose()
    @Type(() => ConversationWaitingCountResponseDto)
    @ApiProperty({
        type: () => [ConversationWaitingCountResponseDto],
        description: 'Chờ bạn per agent, agents with none left out',
    })
    chatbots: ConversationWaitingCountResponseDto[];
}
