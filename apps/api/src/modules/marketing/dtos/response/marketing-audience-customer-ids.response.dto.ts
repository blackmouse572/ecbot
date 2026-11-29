import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

/** Who an audience reaches, as ids: enough to tick or untick them all. */
export class MarketingAudienceCustomerIdsResponseDto {
    @Expose()
    @ApiProperty({
        type: [String],
        description:
            'Reached customer ids, latest message first, at most as many as a send can leave out',
    })
    ids: string[];

    @Expose()
    @ApiProperty({ example: 26, description: 'Every reached customer' })
    total: number;
}
