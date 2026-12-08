import { ApiProperty } from '@nestjs/swagger';

export class AccountChannelQuotaResponseDto {
    @ApiProperty({
        description:
            'Channels connected in the workspace; 0 when the plan has no limit',
        example: 2,
        required: true,
    })
    used: number;

    @ApiProperty({
        description: 'Channels the plan allows; null means unlimited',
        example: 2,
        required: true,
        nullable: true,
        type: Number,
    })
    limit: number | null;
}
