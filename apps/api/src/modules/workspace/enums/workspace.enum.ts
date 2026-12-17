export enum ENUM_WORKSPACE_STATUS {
    ACTIVE = 'ACTIVE',
    /** Locked by an admin: agents stop answering and members cannot open it. */
    SUSPENDED = 'SUSPENDED',
}

/** How many people answer customer messages, picked at sign-up. */
export enum ENUM_WORKSPACE_TEAM_SIZE {
    SOLO = 'SOLO',
    TWO_TO_FIVE = 'TWO_TO_FIVE',
    SIX_TO_TWENTY = 'SIX_TO_TWENTY',
    OVER_TWENTY = 'OVER_TWENTY',
}

/** Where the owner heard about Ecbot, picked at sign-up (attribution only). */
export enum ENUM_WORKSPACE_ACQUISITION_SOURCE {
    FACEBOOK = 'FACEBOOK',
    TIKTOK = 'TIKTOK',
    GOOGLE = 'GOOGLE',
    FRIEND = 'FRIEND',
    COMMUNITY = 'COMMUNITY',
    OTHER = 'OTHER',
}
