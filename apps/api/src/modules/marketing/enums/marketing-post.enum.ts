/** Where a post stands as a whole (Bài đăng tabs). */
export enum ENUM_MARKETING_POST_STATUS {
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
}
