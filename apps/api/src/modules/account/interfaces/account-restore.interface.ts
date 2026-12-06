import { ENUM_ACCOUNT_STATUS } from '../enums/account.enum';
import { AccountConfig } from './account-config.interface';

/** What a deleted channel needs to work again, kept for a short while. */
export interface IAccountRestoreSnapshot {
    /** Another workspace connecting the channel renames the old row's. */
    externalId: string;
    status: ENUM_ACCOUNT_STATUS;
    accessToken: string;
    refreshToken?: string | null;
    tokenExpiresAt?: string | null;
    config?: AccountConfig | null;
}
