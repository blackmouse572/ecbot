import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import {
    ENUM_MARKETING_POST_PLATFORM,
    ENUM_MARKETING_POST_SUGGEST_SOURCE,
} from '../enums/marketing-post.enum';
import { IMarketingPostSuggestSettings } from '../interfaces/marketing-post.interface';

export const MARKETING_POST_QUEUE = 'marketing-post';
export const MARKETING_POST_TASK_PREFIX = 'marketing-post-';
/** A publish run silent this long is taken to have died. */
/** How early a publish task may arrive and still take its post. */
export const MARKETING_POST_EARLY_TOLERANCE_MS = 5000;
export const MARKETING_POST_STALE_CLAIM_MS = 10 * 60 * 1000;

export const MARKETING_POST_MAX_TEXT_LENGTH = 5000;
/** How long the AI may take to write a post or a week of suggestions. Longer
 *  than the 8 s decision default: a week of posts takes 5 to 30 s to write. */
export const MARKETING_POST_WRITE_TIMEOUT_MS = 60_000;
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

/** Gợi ý: a suggestion slot must be at least this far ahead to be approved. */
export const MARKETING_POST_SUGGEST_LEAD_MS = 60 * 60 * 1000;
/** Shopping days this close are worth a post. */
export const MARKETING_POST_SUGGEST_LOOKAHEAD_DAYS = 14;
export const MARKETING_POST_SUGGEST_REASON_MAX = 200;
export const MARKETING_POST_SUGGEST_MAX_PER_WEEK = 7;
export const MARKETING_POST_SUGGEST_AVOID_MAX = 500;
/** What the prompt reads, so a big shop does not blow the context. */
export const MARKETING_POST_SUGGEST_KNOWLEDGE_ITEMS = 20;
export const MARKETING_POST_SUGGEST_OFFERS = 5;
export const MARKETING_POST_SUGGEST_QUESTIONS = 60;
export const MARKETING_POST_SUGGEST_SNIPPET = 300;
/** Mondays (luxon weekday 1) at 07:00 shop time: the week's Gợi ý. */
export const MARKETING_POST_SUGGEST_WEEKDAY = 1;
export const MARKETING_POST_SUGGEST_HOUR = 7;

export const MARKETING_POST_SUGGEST_DEFAULT: IMarketingPostSuggestSettings = {
    enabled: false,
    perWeek: 3,
    time: '20:00',
    days: [2, 4, 6],
    accountIds: [],
    sources: Object.values(ENUM_MARKETING_POST_SUGGEST_SOURCE),
    avoid: null,
};

/** Shopping days in Việt Nam. A `year` pins a lunar date to that year. */
export const MARKETING_SHOPPING_DAYS: {
    month: number;
    day: number;
    year?: number;
    name: string;
}[] = [
    { month: 1, day: 1, name: 'Tết Dương lịch' },
    { month: 2, day: 6, year: 2027, name: 'Tết Nguyên đán' },
    { month: 1, day: 26, year: 2028, name: 'Tết Nguyên đán' },
    { month: 2, day: 14, name: 'Valentine' },
    { month: 3, day: 8, name: 'Quốc tế Phụ nữ' },
    { month: 4, day: 30, name: 'nghỉ lễ 30/4 và 1/5' },
    { month: 6, day: 1, name: 'Quốc tế Thiếu nhi' },
    { month: 9, day: 9, name: 'sale 9/9' },
    { month: 10, day: 10, name: 'sale 10/10' },
    { month: 10, day: 20, name: 'Phụ nữ Việt Nam' },
    { month: 11, day: 11, name: 'sale 11/11' },
    { month: 11, day: 20, name: 'Nhà giáo Việt Nam' },
    { month: 12, day: 12, name: 'sale 12/12' },
    { month: 12, day: 24, name: 'Giáng sinh' },
];

/** Soạn bài photos a shop can upload in 24 hours. */
export const MARKETING_POST_IMAGE_DAILY_MAX = 100;
/** An uploaded photo no post uses is removed after this long. */
export const MARKETING_POST_IMAGE_KEEP_MS = 7 * 24 * 60 * 60 * 1000;
/** Photos removed per sweep run. */
export const MARKETING_POST_IMAGE_SWEEP_BATCH = 500;
/** A post's picture: JPEG only, the one format Instagram takes. The app
 *  turns every photo into a JPEG before it uploads. */
export const MARKETING_POST_IMAGE_MIME = 'image/jpeg';
/** Instagram's limit, the lowest of the four channels. */
export const MARKETING_POST_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
