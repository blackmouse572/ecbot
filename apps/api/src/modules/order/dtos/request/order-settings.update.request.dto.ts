import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator';
import { ORDER_CODE_PREFIX_PATTERN } from '../../constants/order.constant';

export class OrderSettingsUpdateRequestDto {
    @IsOptional()
    @IsBoolean()
    @ApiProperty({ required: false })
    enabled?: boolean;

    @IsOptional()
    @IsString()
    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim().toUpperCase() : value
    )
    @Matches(ORDER_CODE_PREFIX_PATTERN)
    @ApiProperty({
        required: false,
        example: 'LUMI',
        description: '1 to 8 letters or digits, saved in capitals',
    })
    codePrefix?: string;
}
