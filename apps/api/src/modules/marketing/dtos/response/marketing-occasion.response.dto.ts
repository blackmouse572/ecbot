import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** One day in Dịp sắp tới. */
export class MarketingOccasionResponseDto {
    @Expose()
    @ApiProperty({ example: '2027-01-01', description: 'Shop time' })
    date: string;

    @Expose()
    @ApiProperty({ example: 'Tết Dương lịch' })
    name: string;

    @Expose()
    @ApiProperty({ description: "The shop's own date (Dịp của shop)" })
    shop: boolean;

    @Expose()
    @ApiProperty({ description: 'Posts going out that day' })
    posts: number;

    @Expose()
    @ApiProperty({ description: 'Gợi ý waiting for that day' })
    suggested: number;
}
