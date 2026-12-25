/** Where a line of the content profile came from, shown on its row. */
export enum ENUM_MARKETING_PROFILE_SOURCE {
    /** Bạn nhập: the shop typed or kept it. */
    USER = 'USER',
    /** Từ dữ liệu: read from the shop's own ecbot data (agent, posts). */
    DATA = 'DATA',
    /** AI đoán: guessed, until the shop keeps it. */
    AI = 'AI',
}

/** Đối thủ: what the shop does with one difference from a competitor. */
export enum ENUM_MARKETING_PROFILE_GAP {
    /** Mình hơn: say it in posts. */
    WIN = 'WIN',
    /** Nên học: worth copying. */
    LEARN = 'LEARN',
    /** Bỏ qua: not for this shop. */
    SKIP = 'SKIP',
}

/** Where the first-run draft (AI soạn hồ sơ) is. */
export enum ENUM_MARKETING_PROFILE_DRAFT_STATUS {
    RUNNING = 'RUNNING',
    DONE = 'DONE',
    FAILED = 'FAILED',
}
