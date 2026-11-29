import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    MaxLength,
} from 'class-validator';
import { MARKETING_SEND_MAX_TEXT_LENGTH } from '../../constants/marketing-send.constant';

/** Tin 2 and on: a message the steps can send after Tin 1. */
export class MarketingFollowUpRequestDto {
    @ApiProperty({ example: 'Ưu đãi của bạn còn 2 ngày nha {name}.' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(MARKETING_SEND_MAX_TEXT_LENGTH)
    text: string;

    @ApiPropertyOptional({
        description:
            "Left out, each customer gets their product group's photo if it has one.",
    })
    @IsOptional()
    @IsUrl({ protocols: ['https'], require_protocol: true })
    imageUrl?: string;
}
