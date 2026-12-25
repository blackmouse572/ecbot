/** How much of each part the profile keeps, so every writer prompt stays short. */
export const MARKETING_PROFILE_LIMIT = {
    messages: 3,
    pillars: 6,
    personality: 2,
    words: 20,
    word: 40,
    samples: 3,
    competitors: 5,
    gaps: 6,
    shopDates: 20,
    /** One message, gap, quote or fact. */
    line: 300,
    /** A right or wrong voice sentence. */
    sentence: 500,
    /** A sample post. */
    sample: 2200,
    name: 80,
    url: 500,
} as const;

/** Dịp sắp tới looks this many days ahead. */
export const MARKETING_OCCASION_DAYS = 30;

/** Trụ cột nội dung counts the posts of this many days back. */
export const MARKETING_PROFILE_PILLAR_DAYS = 30;

/** The agent's xưng hô ids (`@repo/agent-blueprint` ADDRESS_STYLE) as words. */
export const MARKETING_PROFILE_ADDRESS_WORDS: Record<
    string,
    { self: string; customer: string }
> = {
    em_anhchi: { self: 'em', customer: 'anh chị' },
    minh_ban: { self: 'mình', customer: 'bạn' },
    shop_ban: { self: 'shop', customer: 'bạn' },
    toi_quykhach: { self: 'tôi', customer: 'quý khách' },
};
