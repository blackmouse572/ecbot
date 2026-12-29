export enum ENUM_ACCOUNT_STATUS {
    ACTIVE = 'ACTIVE',
    INACTIVE = 'INACTIVE',
    BLOCKED = 'BLOCKED',
}

/**
 * Channel kind. The value is persisted and travels to the frontend, so it is
 * part of the wire contract — add, never rename.
 */
export enum ENUM_ACCOUNT_TYPE {
    FACEBOOK_ACCOUNT = 'FACEBOOK_ACCOUNT',
    INSTAGRAM_ACCOUNT = 'INSTAGRAM_ACCOUNT',
    FACEBOOK_PAGE = 'FACEBOOK_PAGE',
    INSTAGRAM_PAGE = 'INSTAGRAM_PAGE',
    ZALO_ACCOUNT = 'ZALO_ACCOUNT',
    ZALO_PAGE = 'ZALO_PAGE',
    TIKTOK_SHOP = 'TIKTOK_SHOP',
    SHOPEE_SHOP = 'SHOPEE_SHOP',
    TELEGRAM_BOT = 'TELEGRAM_BOT',
    API_CHANNEL = 'API_CHANNEL',
    WEBSITE_WIDGET = 'WEBSITE_WIDGET',
    WHATSAPP_BUSINESS = 'WHATSAPP_BUSINESS',
    THREADS_ACCOUNT = 'THREADS_ACCOUNT',
    WECHAT_OA = 'WECHAT_OA',
    KAKAO_CHANNEL = 'KAKAO_CHANNEL',
}

/** Why a link left an account unconnected. Absent: another workspace has it. */
export enum ENUM_ACCOUNT_SKIP_REASON {
    PLAN_LIMIT = 'PLAN_LIMIT',
}

/** Whether a channel offered in the Chọn kênh step can be picked. */
export enum ENUM_ACCOUNT_LINK_CANDIDATE_STATE {
    AVAILABLE = 'AVAILABLE',
    /** Already in this workspace: its token is refreshed on confirm. */
    LINKED_HERE = 'LINKED_HERE',
    /** Another workspace has it: it cannot be picked. */
    LINKED_ELSEWHERE = 'LINKED_ELSEWHERE',
}
