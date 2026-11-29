import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    MaxLength,
    ValidateNested,
} from 'class-validator';
import { MARKETING_FOLLOW_UPS_MAX } from '../../constants/marketing-journey.constant';
import {
    MARKETING_BUTTONS_MAX,
    MARKETING_SEND_MAX_NAME_LENGTH,
    MARKETING_SEND_MAX_TEXT_LENGTH,
} from '../../constants/marketing-send.constant';
import { MarketingButtonRequestDto } from './marketing-button.request.dto';
import { ENUM_MARKETING_SEND_MODE } from '../../enums/marketing-send.enum';
import { MarketingAudiencePreviewRequestDto } from './marketing-audience-preview.request.dto';
import { MarketingFollowUpRequestDto } from './marketing-follow-up.request.dto';
import { MarketingStepRequestDto } from './marketing-step.request.dto';

/** A send: who to (a preset or conditions), how often, and the offer. */
export class MarketingSendCreateRequestDto extends MarketingAudiencePreviewRequestDto {
    @ApiProperty({ example: 'Nhắc khách hỏi giá chưa mua' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_SEND_MAX_NAME_LENGTH)
    name: string;

    @ApiProperty({
        enum: ENUM_MARKETING_SEND_MODE,
        description:
            'ONCE: Chỉ gửi 1 lần. AUTO: Tự gửi mỗi ngày to customers who newly match.',
    })
    @IsEnum(ENUM_MARKETING_SEND_MODE)
    mode: ENUM_MARKETING_SEND_MODE;

    @ApiProperty({
        example:
            'Chào {name}, {product} bạn hỏi vẫn còn hàng. Lumi giảm 10% cho đơn đặt trước 20/11 nha.',
        description:
            '{name} and {product} are filled in for each customer: their name, and the product group they asked about (or bought, for a bought stage).',
    })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_SEND_MAX_TEXT_LENGTH)
    text: string;

    @ApiPropertyOptional({
        description:
            "A picture sent before the text. Left out, each customer gets their product group's photo if it has one.",
    })
    @IsOptional()
    @IsUrl({ protocols: ['https'], require_protocol: true })
    imageUrl?: string;

    @ApiPropertyOptional({
        type: [MarketingButtonRequestDto],
        description: 'Under Tin 1. Each button gives url or reply, not both.',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MARKETING_BUTTONS_MAX)
    @ValidateNested({ each: true })
    @Type(() => MarketingButtonRequestDto)
    buttons?: MarketingButtonRequestDto[];

    @ApiPropertyOptional({
        type: [MarketingFollowUpRequestDto],
        description: 'Tạo tuỳ chỉnh: Tin 2 and on, for the steps to send.',
    })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(MARKETING_FOLLOW_UPS_MAX)
    @ValidateNested({ each: true })
    @Type(() => MarketingFollowUpRequestDto)
    followUps?: MarketingFollowUpRequestDto[];

    @ApiPropertyOptional({
        type: [MarketingStepRequestDto],
        description:
            'Tạo tuỳ chỉnh: what each reached customer goes through, at most 20 steps with at least one SEND. Left out, everyone gets Tin 1 once.',
    })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => MarketingStepRequestDto)
    steps?: MarketingStepRequestDto[];

    @ApiPropertyOptional({
        default: true,
        description: 'Steps stop for a customer who orders.',
    })
    @IsOptional()
    @IsBoolean()
    stopOnOrder?: boolean;

    @ApiPropertyOptional({
        default: true,
        description:
            'Steps stop for a customer who answers one of their messages.',
    })
    @IsOptional()
    @IsBoolean()
    stopOnReply?: boolean;
}
