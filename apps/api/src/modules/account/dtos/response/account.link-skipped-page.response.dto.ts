import { ApiProperty } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import {
    ENUM_ACCOUNT_SKIP_REASON,
    ENUM_ACCOUNT_TYPE,
} from '../../enums/account.enum';
import { AccountLinkSkippedWorkspaceResponseDto } from './account.link-skipped-workspace.response.dto';

/**
 * An account a link left unconnected: another workspace already has it, or
 * the plan has no channel left for it.
 */
export class AccountLinkSkippedPageResponseDto {
    @ApiProperty({ description: 'Platform id of the account', example: '1234' })
    externalId: string;

    @ApiProperty({ example: 'My Shop' })
    name: string;

    @ApiProperty({ required: false })
    avatar?: string;

    @ApiProperty({
        enum: ENUM_ACCOUNT_TYPE,
        example: ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE,
    })
    type: ENUM_ACCOUNT_TYPE;

    @ApiProperty({
        description:
            'The workspace that already connected this account, only when the user belongs to it',
        type: AccountLinkSkippedWorkspaceResponseDto,
        required: false,
    })
    @IsOptional()
    workspace?: AccountLinkSkippedWorkspaceResponseDto;

    @ApiProperty({
        enum: ENUM_ACCOUNT_SKIP_REASON,
        required: false,
        description:
            'PLAN_LIMIT: the plan has no channel left. Absent: another workspace has it',
    })
    @IsOptional()
    reason?: ENUM_ACCOUNT_SKIP_REASON;
}
