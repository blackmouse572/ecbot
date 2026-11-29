import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { ENUM_MARKETING_STEP_TYPE } from '../../enums/marketing-journey.enum';

export class MarketingStepResponseDto {
    @Expose()
    @ApiProperty({ enum: ENUM_MARKETING_STEP_TYPE })
    type: ENUM_MARKETING_STEP_TYPE;

    @Expose()
    @ApiPropertyOptional({ description: 'WAIT' })
    hours?: number;

    @Expose()
    @ApiPropertyOptional({ description: 'SEND: 0 = Tin 1' })
    message?: number;

    @Expose()
    @ApiPropertyOptional({ description: 'TAG' })
    tagId?: string;

    @Expose()
    @ApiPropertyOptional({ type: () => [MarketingStepResponseDto] })
    @Type(() => MarketingStepResponseDto)
    yes?: MarketingStepResponseDto[];

    @Expose()
    @ApiPropertyOptional({ type: () => [MarketingStepResponseDto] })
    @Type(() => MarketingStepResponseDto)
    no?: MarketingStepResponseDto[];
}
