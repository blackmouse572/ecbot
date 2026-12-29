import { ApiProperty } from '@nestjs/swagger';
import { AccountLinkCandidateResponseDto } from './account.link-candidate.response.dto';

export class AccountLinkPreviewResponseDto {
    @ApiProperty({
        description: 'Pass to the confirm call within 15 minutes',
        format: 'uuid',
    })
    selectionId: string;

    @ApiProperty({ type: [AccountLinkCandidateResponseDto] })
    candidates: AccountLinkCandidateResponseDto[];

    @ApiProperty({
        description: 'Channels the plan still allows; null when unlimited',
        type: Number,
        nullable: true,
    })
    slotsLeft: number | null;
}
