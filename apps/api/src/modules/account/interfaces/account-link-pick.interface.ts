import { FacebookPageResponseDto } from '@app/common/facebook/dtos/facebook-page.response.dto';
import { IOAuthTokenResult } from '@app/common/oauth/interfaces/oauth-platform.interface';
import {
    ENUM_ACCOUNT_LINK_CANDIDATE_STATE,
    ENUM_ACCOUNT_TYPE,
} from '../enums/account.enum';

/** A login kept (encrypted, short-lived) while its channels are picked. */
export interface IAccountLinkPickSession {
    workspaceId: string;
    userId: string;
    platform: ENUM_ACCOUNT_TYPE;
    profile: IOAuthTokenResult;
    pages: FacebookPageResponseDto[];
}

/** One channel the login offers. */
export interface IAccountLinkOption {
    externalId: string;
    name: string;
    avatar?: string;
    type: ENUM_ACCOUNT_TYPE;
}

export interface IAccountLinkCandidate extends IAccountLinkOption {
    state: ENUM_ACCOUNT_LINK_CANDIDATE_STATE;
    /** Only for a member of the workspace that has it. */
    workspace?: { name: string };
}

export interface IAccountLinkPreview {
    selectionId: string;
    candidates: IAccountLinkCandidate[];
    /** Channels the plan still allows; null when it has no limit. */
    slotsLeft: number | null;
}
