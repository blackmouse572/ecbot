import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class MarketingFollowUpResponseDto {
    @Expose()
    @ApiProperty({ description: 'May hold {name} and {product}' })
    text: string;

    @Expose()
    @ApiProperty({ nullable: true, type: String })
    imageUrl: string | null;
}
