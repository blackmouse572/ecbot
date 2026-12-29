import { ENUM_ACCOUNT_TYPE } from '../enums/account.enum';

/** Media folders deleted in parallel when a channel and its conversations go. */
export const ACCOUNT_MEDIA_DELETE_CONCURRENCY = 10;

/** How long an admin can undo a channel delete (Hoàn tác on the result). */
export const ACCOUNT_RESTORE_TTL_SECONDS = 10 * 60;

/**
 * Rows that only parent real channels (a personal Facebook login, a legacy
 * Instagram login). Hidden from channel lists, so they never count toward a
 * plan's channel limit.
 */
export const ACCOUNT_PERSONAL_TYPES: readonly ENUM_ACCOUNT_TYPE[] = [
    ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
    ENUM_ACCOUNT_TYPE.INSTAGRAM_ACCOUNT,
];

/**
 * Logins that bring several channels (Facebook Pages, a WhatsApp Business
 * account's numbers): the user picks which ones connect.
 */
export const ACCOUNT_PICKABLE_PLATFORMS = [
    ENUM_ACCOUNT_TYPE.FACEBOOK_ACCOUNT,
    ENUM_ACCOUNT_TYPE.WHATSAPP_BUSINESS,
] as const;

/** How long a login waits for its channels to be picked. */
export const ACCOUNT_LINK_PICK_TTL_SECONDS = 15 * 60;
