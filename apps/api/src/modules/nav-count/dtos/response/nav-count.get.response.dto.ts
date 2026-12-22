import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';

export class NavCountGetResponseDto {
    @Expose()
    @ApiProperty({ description: 'Pending customer merge suggestions' })
    pendingSuggestions: number;

    @Expose()
    @ApiProperty({
        description: 'Accounts in a blocked state needing attention',
    })
    accountsNeedingAttention: number;

    @Expose()
    @ApiProperty({
        description:
            'Tools with a broken connection (re-auth / expired / revoked)',
    })
    toolsNeedingAttention: number;

    @Expose()
    @ApiProperty({
        description:
            'Customers at the Hỏi giá stage who wrote in the last 24 hours',
    })
    recentPriceAsks: number;

    @Expose()
    @ApiProperty({
        description: 'Open questions the agents could not answer',
    })
    knowledgeGaps: number;

    @Expose()
    @ApiProperty({ description: 'Orders waiting in Chờ chốt (PENDING)' })
    pendingOrders: number;
}
