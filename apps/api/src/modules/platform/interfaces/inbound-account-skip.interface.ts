import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';

/**
 * What is kept for a channel whose events are skipped: enough for the skip
 * log line (id, type) and to tell a deleted channel from one with no agent.
 * Stored as JSON, so the date travels as an ISO string.
 */
export interface IInboundAccountSkip {
    id: string;
    type: ENUM_ACCOUNT_TYPE;
    deletedAt: string | null;
}
