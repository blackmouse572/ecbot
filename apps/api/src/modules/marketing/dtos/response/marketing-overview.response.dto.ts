import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_MARKETING_TODO } from '../../enums/marketing-overview.enum';

export class MarketingOverviewStageDto {
    @Expose()
    @ApiProperty({
        enum: ENUM_CUSTOMER_JOURNEY_STAGE,
    })
    stage: ENUM_CUSTOMER_JOURNEY_STAGE;

    @Expose()
    @ApiProperty({ example: 274, description: 'Customers at the stage now' })
    current: number;

    @Expose()
    @ApiProperty({
        example: 292,
        description: 'Customers at the stage 7 days ago',
    })
    previous: number;
}

export class MarketingOverviewStageCountDto {
    @Expose()
    @ApiProperty({
        enum: ENUM_CUSTOMER_JOURNEY_STAGE,
    })
    stage: ENUM_CUSTOMER_JOURNEY_STAGE;

    @Expose()
    @ApiProperty({ example: 820 })
    count: number;
}

export class MarketingOverviewFunnelDto {
    @Expose()
    @ApiProperty({
        enum: ENUM_ACCOUNT_TYPE,
        description: 'The channel the customers first wrote from',
    })
    platform: ENUM_ACCOUNT_TYPE;

    @Expose()
    @Type(() => MarketingOverviewStageCountDto)
    @ApiProperty({
        type: [MarketingOverviewStageCountDto],
        description:
            'Customers who reached each stage or a later one, in stage order',
    })
    stages: MarketingOverviewStageCountDto[];
}

export class MarketingOverviewMoveDto {
    @Expose()
    @ApiProperty({
        enum: ENUM_CUSTOMER_JOURNEY_STAGE,
    })
    from: ENUM_CUSTOMER_JOURNEY_STAGE;

    @Expose()
    @ApiProperty({
        enum: ENUM_CUSTOMER_JOURNEY_STAGE,
    })
    to: ENUM_CUSTOMER_JOURNEY_STAGE;

    @Expose()
    @ApiProperty({ example: 43 })
    count: number;
}

export class MarketingOverviewTodoCountDto {
    @Expose()
    @ApiProperty({ example: 48, description: 'Customers worth a message' })
    count: number;

    @Expose()
    @ApiProperty({
        example: 6,
        description: 'Customers left out: opted out, paused or Khó chịu',
    })
    excluded: number;
}

export class MarketingOverviewTodoDto extends MarketingOverviewTodoCountDto {
    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_TODO })
    key: ENUM_MARKETING_TODO;
}

export class MarketingOverviewHealthDto {
    @Expose()
    @ApiProperty({ example: 7, description: 'Opt-outs within the range' })
    optOuts: number;

    @Expose()
    @ApiProperty({ example: 5, description: 'Opt-outs in the range before' })
    optOutsPrevious: number;

    @Expose()
    @ApiProperty({ example: 244, description: 'Customers paused now' })
    paused: number;

    @Expose()
    @ApiProperty({ example: 1963, description: 'Offers sent within the range' })
    sent: number;

    @Expose()
    @ApiProperty({
        example: 1722,
        description: 'Offers sent in the range before',
    })
    sentPrevious: number;

    @Expose()
    @ApiProperty({
        example: 105,
        description: 'Offers sent within the range that got a reply',
    })
    replied: number;

    @Expose()
    @ApiProperty({
        example: 98,
        description: 'Offers sent in the range before that got a reply',
    })
    repliedPrevious: number;

    @Expose()
    @ApiProperty({
        example: 6,
        description: 'Posts published within the range',
    })
    posts: number;

    @Expose()
    @ApiProperty({
        example: 4,
        description: 'Posts published in the range before',
    })
    postsPrevious: number;

    @Expose()
    @ApiProperty({
        example: 6.1,
        nullable: true,
        type: Number,
        description:
            'Percent of the offers sent within the range that got a reply; null when none went out',
    })
    replyRate: number | null;

    @Expose()
    @ApiProperty({
        example: 9,
        nullable: true,
        type: Number,
        description: 'Reply rate in the range before; null when none went out',
    })
    replyRatePrevious: number | null;

    @Expose()
    @ApiProperty({
        example: 94,
        description:
            'Confirmed orders within the range placed in the 7 days after an offer',
    })
    orders: number;

    @Expose()
    @ApiProperty({
        example: 85,
        description: 'Orders after an offer in the range before',
    })
    ordersPrevious: number;
}

export class MarketingOverviewNudgesDto {
    @Expose()
    @ApiProperty({
        example: 40,
        description:
            'Nudges the bot sent within the range to customers who asked the price and did not buy',
    })
    sent: number;

    @Expose()
    @ApiProperty({
        example: 30,
        description: 'Nudges sent in the range before',
    })
    sentPrevious: number;

    @Expose()
    @ApiProperty({
        example: 14,
        description: 'Nudges the customer answered within 24 hours',
    })
    replied: number;

    @Expose()
    @ApiProperty({ example: 9, description: 'Answered, in the range before' })
    repliedPrevious: number;

    @Expose()
    @ApiProperty({
        example: 5,
        description:
            'Nudges followed by a confirmed order or booking within 7 days',
    })
    orders: number;

    @Expose()
    @ApiProperty({
        example: 2,
        description: 'Orders after a nudge, in the range before',
    })
    ordersPrevious: number;

    @Expose()
    @ApiProperty({
        example: 11,
        description:
            'Nudges dropped because the customer wrote first or the bot found nothing to say',
    })
    notNeeded: number;

    @Expose()
    @ApiProperty({ example: 8, description: 'Dropped, in the range before' })
    notNeededPrevious: number;
}

export class MarketingOverviewResponseDto {
    @Expose()
    @ApiProperty({ example: 3502, description: 'Live customers' })
    total: number;

    @Expose()
    @ApiProperty({ example: 7, description: 'Length of the range, in days' })
    days: number;

    @Expose()
    @ApiProperty({ description: 'Start of the range' })
    since: Date;

    @Expose()
    @Type(() => MarketingOverviewStageDto)
    @ApiProperty({
        type: [MarketingOverviewStageDto],
        description: 'In stage order',
    })
    stages: MarketingOverviewStageDto[];

    @Expose()
    @ApiProperty({
        example: 402,
        description: 'Lâu không nhắn: no message and no order for 120 days',
    })
    dormant: number;

    @Expose()
    @Type(() => MarketingOverviewFunnelDto)
    @ApiProperty({
        type: [MarketingOverviewFunnelDto],
        description: 'Largest channel first',
    })
    funnel: MarketingOverviewFunnelDto[];

    @Expose()
    @Type(() => MarketingOverviewMoveDto)
    @ApiProperty({
        type: [MarketingOverviewMoveDto],
        description: 'Largest first',
    })
    moves: MarketingOverviewMoveDto[];

    @Expose()
    @Type(() => MarketingOverviewTodoDto)
    @ApiProperty({
        type: [MarketingOverviewTodoDto],
        description: 'Việc nên làm, in stage order',
    })
    todos: MarketingOverviewTodoDto[];

    @Expose()
    @Type(() => MarketingOverviewTodoCountDto)
    @ApiProperty({
        type: MarketingOverviewTodoCountDto,
        description: 'Customers in any row, each counted once',
    })
    todoTotal: MarketingOverviewTodoCountDto;

    @Expose()
    @Type(() => MarketingOverviewHealthDto)
    @ApiProperty({ type: MarketingOverviewHealthDto })
    health: MarketingOverviewHealthDto;

    @Expose()
    @Type(() => MarketingOverviewNudgesDto)
    @ApiProperty({
        type: MarketingOverviewNudgesDto,
        nullable: true,
        description:
            'Nhắc khách hỏi giá chưa mua; null when no agent has it on',
    })
    nudges: MarketingOverviewNudgesDto | null;
}
