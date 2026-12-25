/** Where a post stands as a whole (Bài đăng tabs). */
export enum ENUM_MARKETING_POST_STATUS {
    /** Gợi ý: the bot wrote it; nothing is posted until the shop approves. */
    SUGGESTED = 'SUGGESTED',
    DRAFT = 'DRAFT',
    SCHEDULED = 'SCHEDULED',
    PUBLISHING = 'PUBLISHING',
    /** Every account got the post. */
    PUBLISHED = 'PUBLISHED',
    /** At least one account did not; see each target's error. */
    FAILED = 'FAILED',
}

/** One account's copy of a post. */
export enum ENUM_MARKETING_POST_TARGET_STATUS {
    PENDING = 'PENDING',
    PUBLISHED = 'PUBLISHED',
    FAILED = 'FAILED',
}

/** The channels a post can go to, each with its own AI version. */
export enum ENUM_MARKETING_POST_PLATFORM {
    FACEBOOK = 'FACEBOOK',
    INSTAGRAM = 'INSTAGRAM',
    THREADS = 'THREADS',
    TELEGRAM = 'TELEGRAM',
}

/** Who made the post: the shop in Soạn bài, or a weekly bot suggestion. */
export enum ENUM_MARKETING_POST_SOURCE {
    MANUAL = 'MANUAL',
    SUGGESTION = 'SUGGESTION',
}

export enum ENUM_MARKETING_POST_PROCESS {
    PUBLISH = 'marketing-post.publish',
    /** Write a workspace's Gợi ý for the week. */
    SUGGEST = 'marketing-post.suggest',
    /** Draft a workspace's content profile on first run (AI soạn hồ sơ). */
    PROFILE_DRAFT = 'marketing-post.profile-draft',
}

/** Why an account did not get the post, so the app can offer the right fix. */
export enum ENUM_MARKETING_POST_ERROR {
    /** Bật đăng bài: the account has not allowed posting yet. */
    NEEDS_PERMISSION = 'NEEDS_PERMISSION',
    /** The login expired or was removed: connect it again in Kênh. */
    NOT_CONNECTED = 'NOT_CONNECTED',
    /** Telegram: no channel chosen for the bot to post in. */
    CHANNEL_NOT_SET = 'CHANNEL_NOT_SET',
    /** The channel refused it (bad picture, too long, rate limit...): Thử lại. */
    FAILED = 'FAILED',
}

/** Cài đặt gợi ý, "Lấy ý từ": what the bot reads to suggest posts. */
export enum ENUM_MARKETING_POST_SUGGEST_SOURCE {
    /** Products and notes in Kho kiến thức. */
    KNOWLEDGE = 'KNOWLEDGE',
    /** Offers running in Tiếp thị. */
    OFFERS = 'OFFERS',
    /** What customers asked most this week. */
    QUESTIONS = 'QUESTIONS',
    /** Holidays and sale days (12/12, Tết, 8/3). */
    HOLIDAYS = 'HOLIDAYS',
}
