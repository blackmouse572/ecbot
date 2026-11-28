import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsEnum,
    IsInt,
    IsOptional,
    IsUUID,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';
import { MARKETING_WAIT_MAX_HOURS } from '../../constants/marketing-journey.constant';
import { ENUM_MARKETING_STEP_TYPE } from '../../enums/marketing-journey.enum';

/**
 * One step: WAIT takes `hours`, SEND `message` (0 = Tin 1, 1 = the first
 * follow-up), TAG `tagId`, IF_REPLIED the `yes` and `no` branches (steps
 * with no branch of their own). HANDOVER takes nothing.
 */
export class MarketingStepRequestDto {
    @ApiProperty({ enum: ENUM_MARKETING_STEP_TYPE })
    @IsEnum(ENUM_MARKETING_STEP_TYPE)
    type: ENUM_MARKETING_STEP_TYPE;

    @ApiPropertyOptional({ minimum: 1, maximum: MARKETING_WAIT_MAX_HOURS })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(MARKETING_WAIT_MAX_HOURS)
    hours?: number;

    @ApiPropertyOptional({ minimum: 0 })
    @IsOptional()
    @IsInt()
    @Min(0)
    message?: number;

    @ApiPropertyOptional({ description: 'A customer tag of the workspace' })
    @IsOptional()
    @IsUUID()
    tagId?: string;

    @ApiPropertyOptional({ type: () => [MarketingStepRequestDto] })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => MarketingStepRequestDto)
    yes?: MarketingStepRequestDto[];

    @ApiPropertyOptional({ type: () => [MarketingStepRequestDto] })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => MarketingStepRequestDto)
    no?: MarketingStepRequestDto[];
}
