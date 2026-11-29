import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class MarketingButtonResponseDto {
    @Expose()
    @ApiProperty()
    label: string;

    @Expose()
    @ApiPropertyOptional({ description: 'Mở link' })
    url?: string;

    @Expose()
    @ApiPropertyOptional({ description: 'Gửi tin tiếp: what the bot sends' })
    reply?: string;
}
