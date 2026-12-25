/** The same source in the same chat is one arrival within this window. */
export const CUSTOMER_ARRIVAL_REPEAT_MS = 24 * 60 * 60 * 1000;

/**
 * A chat with no signal and no arrival yet counts as Nhắn thẳng only while
 * it is this new: older chats predate arrivals, and nobody knows how they
 * started.
 */
export const CUSTOMER_ARRIVAL_DIRECT_MS = 10 * 60 * 1000;

/** The bot is told where the customer came from for this long. */
export const CUSTOMER_ARRIVAL_BOT_NOTE_MS = 24 * 60 * 60 * 1000;

/** Longest label (ad title, page, post text) and grouping key kept. */
export const CUSTOMER_ARRIVAL_LABEL_MAX = 200;
export const CUSTOMER_ARRIVAL_KEY_MAX = 255;

/** Most rows the Khách đến từ report returns, most new customers first. The
 *  page searches and sorts these in the browser. */
export const CUSTOMER_ARRIVAL_REPORT_MAX = 500;

/**
 * Referring sites grouped by name, so the shop sees "Google", not a URL.
 * The first pattern that matches the host wins.
 */
export const CUSTOMER_ARRIVAL_REFERRERS: [RegExp, string][] = [
    [/(^|\.)google\.[a-z.]+$/, 'google'],
    [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
    [/(^|\.)instagram\.com$/, 'instagram'],
    [/(^|\.)tiktok\.com$/, 'tiktok'],
    [/(^|\.)shopee\.[a-z.]+$/, 'shopee'],
    [/(^|\.)lazada\.[a-z.]+$/, 'lazada'],
    [/(^|\.)zalo\.me$/, 'zalo'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
    [/(^|\.)(threads\.net|threads\.com)$/, 'threads'],
    [/(^|\.)bing\.com$/, 'bing'],
    [/(^|\.)coccoc\.com$/, 'coccoc'],
];

/** `utm_medium` values that mean a paid click. */
export const CUSTOMER_ARRIVAL_PAID_MEDIUMS = new Set([
    'cpc',
    'ppc',
    'cpm',
    'paid',
    'paid_social',
    'paidsocial',
    'ads',
]);
