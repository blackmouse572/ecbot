import {
    ENUM_MARKETING_PROFILE_GAP,
    ENUM_MARKETING_PROFILE_SOURCE,
} from '../enums/marketing-profile.enum';

/** Thông điệp: one thing every post should leave the reader with. */
export interface IMarketingProfileMessage {
    text: string;
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

/** Trụ cột nội dung: a kind of post and its share of the mix, in percent. */
export interface IMarketingProfilePillar {
    name: string;
    target: number;
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

/**
 * Giọng thương hiệu. Cách nói uses the agent profile's ids
 * (`@repo/agent-blueprint` PERSONALITY, FORMALITY) so the two read alike.
 */
export interface IMarketingProfileVoice {
    personality: string[];
    formality: string | null;
    /** Xưng hô: how the shop calls itself and its customers ("em", "anh chị"). */
    addressSelf: string | null;
    addressCustomer: string | null;
    emoji: boolean;
    /** Từ ngữ nên dùng / tránh. */
    use: string[];
    avoid: string[];
    /** Đúng giọng / Sai giọng: one sentence each, the same idea. */
    right: string | null;
    wrong: string | null;
    /** Bài mẫu: posts the shop likes the sound of. */
    samples: string[];
}

/** Thông tin cố định: written exactly as given, never guessed. */
export interface IMarketingProfileFacts {
    hotline: string | null;
    link: string | null;
    address: string | null;
    /** Không nhắc đến: things no post or message may mention. */
    neverMention: string | null;
}

export interface IMarketingProfileGap {
    label: ENUM_MARKETING_PROFILE_GAP;
    text: string;
}

/** Đối thủ: quotes from their page, or null for Không nêu. */
export interface IMarketingProfileCompetitor {
    name: string;
    url: string | null;
    promise: string | null;
    audience: string | null;
    price: string | null;
    delivery: string | null;
    readAt: Date | null;
    gaps: IMarketingProfileGap[];
    source: ENUM_MARKETING_PROFILE_SOURCE;
}

/** Dịp của shop: a date the shop marks itself, yearly unless `year` is set. */
export interface IMarketingProfileShopDate {
    name: string;
    month: number;
    day: number;
    year: number | null;
}

/** The whole content profile, as the writers read it. */
export interface IMarketingProfile {
    messages: IMarketingProfileMessage[];
    pillars: IMarketingProfilePillar[];
    voice: IMarketingProfileVoice | null;
    facts: IMarketingProfileFacts | null;
    competitors: IMarketingProfileCompetitor[];
    shopDates: IMarketingProfileShopDate[];
}

/** One day in Dịp sắp tới, a public holiday or the shop's own. */
export interface IMarketingOccasion {
    /** yyyy-MM-dd in the shop's time zone. */
    date: string;
    name: string;
    shop: boolean;
    /** Posts set to go out (or gone out) that day, suggestions left out. */
    posts: number;
}
