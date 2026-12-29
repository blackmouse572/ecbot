import { ApiProperty } from '@nestjs/swagger';
import {
    ENUM_ACCOUNT_LINK_CANDIDATE_STATE,
    ENUM_ACCOUNT_TYPE,
} from '../../enums/account.enum';
import { AccountLinkSkippedWorkspaceResponseDto } from './account.link-skipped-workspace.response.dto';

/** A channel the login offers in the Chọn kênh step. */
export class AccountLinkCandidateResponseDto {
    @ApiProperty({ description: 'Platform id of the channel', example: '1234' })
    externalId: string;

    @ApiProperty({ example: 'Mộc Skincare' })
    name: string;

    @ApiProperty({ required: false })
    avatar?: string;

    @ApiProperty({
        enum: ENUM_ACCOUNT_TYPE,
        example: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
    })
    type: ENUM_ACCOUNT_TYPE;

    @ApiProperty({
        enum: ENUM_ACCOUNT_LINK_CANDIDATE_STATE,
        description:
            'AVAILABLE can be picked. LINKED_HERE is already in this workspace (refreshed on confirm). LINKED_ELSEWHERE belongs to another workspace and cannot be picked.',
    })
    state: ENUM_ACCOUNT_LINK_CANDIDATE_STATE;

    @ApiProperty({
        description:
            'The workspace that has it, only when the user belongs to that workspace',
        type: AccountLinkSkippedWorkspaceResponseDto,
        required: false,
    })
    workspace?: AccountLinkSkippedWorkspaceResponseDto;
}
