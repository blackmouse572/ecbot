import { ApiProperty } from '@nestjs/swagger';

export class EmailHandoffDto {
    @ApiProperty({ required: true, example: 'Linh' })
    chatbotName: string;

    @ApiProperty({ required: true, example: 'Kunmart' })
    workspaceName: string;

    @ApiProperty({
        required: true,
        example: 'keyword_trigger',
        description:
            'Handoff reason code (keyword_trigger, fallback_threshold, tag_trigger, or other), or tag_notice for a notify-only tag',
    })
    reason: string;

    @ApiProperty({
        required: false,
        example: 'Order placed',
        description: 'The notify-only tag the customer got (tag_notice only)',
    })
    tagName?: string;

    @ApiProperty({
        required: true,
        example: '/kunmart/conversations/abc-123',
        description: 'Relative path to the conversation',
    })
    conversationUrl: string;

    @ApiProperty({
        required: false,
        description:
            'What staff read instead of the whole chat: what the customer wants, what they gave, what the bot promised, what nobody answered',
    })
    brief?: {
        needs: string;
        given: string;
        promised: string;
        unanswered: string[];
    };

    @ApiProperty({
        required: false,
        example: 'vi',
        description: 'Language to write the email in; English otherwise',
    })
    language?: string;
}
