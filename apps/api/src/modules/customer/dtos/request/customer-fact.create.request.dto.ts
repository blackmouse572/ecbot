import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CUSTOMER_FACT_TEXT_MAX } from '../../constants/customer-fact.constant';
import { ENUM_CUSTOMER_FACT_KIND } from '../../enums/customer-fact.enum';

export class CustomerFactCreateRequestDto {
    @IsEnum(ENUM_CUSTOMER_FACT_KIND)
    @ApiProperty({ enum: ENUM_CUSTOMER_FACT_KIND })
    kind: ENUM_CUSTOMER_FACT_KIND;

    @Transform(({ value }) =>
        typeof value === 'string' ? value.trim() : value
    )
    @IsString()
    @IsNotEmpty()
    @MaxLength(CUSTOMER_FACT_TEXT_MAX)
    @ApiProperty({ maxLength: CUSTOMER_FACT_TEXT_MAX })
    text: string;
}
