import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';

export const MARKETING_POST_QUEUE = 'marketing-post';
export const MARKETING_POST_TASK_PREFIX = 'marketing-post-';
/** A publish run silent this long is taken to have died. */
/** How early a publish task may arrive and still take its post. */
export const MARKETING_POST_EARLY_TOLERANCE_MS = 5000;
export const MARKETING_POST_STALE_CLAIM_MS = 10 * 60 * 1000;

export const MARKETING_POST_MAX_TEXT_LENGTH = 5000;
export const MARKETING_POST_MAX_IMAGES = 10;
export const MARKETING_POST_MAX_ACCOUNTS = 30;

export const MARKETING_POST_LIST_AVAILABLE_SEARCH = ['text'];
export const MARKETING_POST_LIST_AVAILABLE_ORDER_BY = [
    'createdAt',
    'scheduledAt',
    'publishedAt',
];

/** The account types a post can go to, and the version each one uses. */
export const MARKETING_POST_ACCOUNT_PLATFORM: Partial<
    Record<ENUM_ACCOUNT_TYPE, ENUM_MARKETING_POST_PLATFORM>
> = {
    [ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE]: ENUM_MARKETING_POST_PLATFORM.FACEBOOK,
    [ENUM_ACCOUNT_TYPE.INSTAGRAM_PAGE]: ENUM_MARKETING_POST_PLATFORM.INSTAGRAM,
    [ENUM_ACCOUNT_TYPE.THREADS_ACCOUNT]: ENUM_MARKETING_POST_PLATFORM.THREADS,
    [ENUM_ACCOUNT_TYPE.TELEGRAM_BOT]: ENUM_MARKETING_POST_PLATFORM.TELEGRAM,
};

/** What each channel takes, so the AI version and the publisher agree. */
export const MARKETING_POST_PLATFORM_LIMIT: Record<
    ENUM_MARKETING_POST_PLATFORM,
    { maxText: number; needsImage: boolean }
> = {
    [ENUM_MARKETING_POST_PLATFORM.FACEBOOK]: {
        maxText: 5000,
        needsImage: false,
    },
    [ENUM_MARKETING_POST_PLATFORM.INSTAGRAM]: {
        maxText: 2200,
        needsImage: true,
    },
    [ENUM_MARKETING_POST_PLATFORM.THREADS]: { maxText: 500, needsImage: false },
    [ENUM_MARKETING_POST_PLATFORM.TELEGRAM]: {
        maxText: 4096,
        needsImage: false,
    },
};

/** Publishers that post for one channel; empty until they are wired in. */
export const MARKETING_POST_PUBLISHERS = 'MARKETING_POST_PUBLISHERS';
