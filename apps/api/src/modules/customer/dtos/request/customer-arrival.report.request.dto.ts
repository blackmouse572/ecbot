import { ENUM_ANALYTICS_RANGE } from '@app/modules/analytics/constants/analytics.constant';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

export class CustomerArrivalReportRequestDto {
    @ApiPropertyOptional({
        enum: ENUM_ANALYTICS_RANGE,
        default: ENUM_ANALYTICS_RANGE.DAYS_30,
        description: 'The days the report covers, up to now.',
    })
    @IsOptional()
    @IsEnum(ENUM_ANALYTICS_RANGE)
    range: ENUM_ANALYTICS_RANGE = ENUM_ANALYTICS_RANGE.DAYS_30;
}
