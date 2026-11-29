import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Expose, Type } from 'class-transformer';
import { MarketingButtonResponseDto } from './marketing-button.response.dto';

export class MarketingFollowUpResponseDto {
    @Expose()
    @ApiProperty({ description: 'May hold {name} and {product}' })
    text: string;

    @Expose()
    @ApiProperty({ nullable: true, type: String })
    imageUrl: string | null;

    @Expose()
    @ApiPropertyOptional({ type: [MarketingButtonResponseDto] })
    @Type(() => MarketingButtonResponseDto)
    buttons?: MarketingButtonResponseDto[];
}
