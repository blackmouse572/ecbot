import { MarketingDraftLanguage } from '../constants/marketing-draft.constant';
import {
    ENUM_MARKETING_DRAFT_REWRITE,
    ENUM_MARKETING_DRAFT_TONE,
} from '../enums/marketing-draft.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import {
    ENUM_MARKETING_POST_PLATFORM,
    ENUM_MARKETING_POST_SUGGEST_SOURCE,
} from '../enums/marketing-post.enum';

export type IMarketingPostVariants = Partial<
    Record<ENUM_MARKETING_POST_PLATFORM, string>
>;

export interface IMarketingPostContent {
    text: string;
    imageUrls: string[];
}

export interface IMarketingPostPublished {
    remoteId: string;
    permalink?: string | null;
}

/** Posts on one channel with the account's own token. */
export interface IMarketingPostPublisher {
    readonly platform: ENUM_MARKETING_POST_PLATFORM;
    publish(
        account: AccountEntity,
        content: IMarketingPostContent
    ): Promise<IMarketingPostPublished>;
}

export interface IMarketingPostSave {
    text: string;
    imageUrls: string[];
    variants: IMarketingPostVariants;
    accountIds: string[];
    /** Null or left out with draft false: post now. */
    publishAt?: Date | null;
    draft: boolean;
}

export interface IMarketingPostVariantInput {
    /** What the shop wrote in Soạn bài. */
    text: string;
    /** "Sửa bản này": the channel's current version, which `rewrite` works on. */
    previous?: string;
    rewrite?: ENUM_MARKETING_DRAFT_REWRITE;
    tone?: ENUM_MARKETING_DRAFT_TONE;
    language?: MarketingDraftLanguage;
}

/** Cài đặt gợi ý, kept per workspace in `marketing_settings.post_suggest`. */
export interface IMarketingPostSuggestSettings {
    enabled: boolean;
    perWeek: number;
    /** "HH:mm", shop time. */
    time: string;
    /** 1 Monday to 7 Sunday. */
    days: number[];
    /** "Đăng lên": the accounts suggestions go to. */
    accountIds: string[];
    sources: ENUM_MARKETING_POST_SUGGEST_SOURCE[];
    /** "Bot không được nhắc đến". */
    avoid: string | null;
    /** Monday (ISO date) of the last week suggestions were written for. */
    lastWeek?: string;
}

/** One post the model suggested, with why. */
export interface IMarketingPostSuggestion {
    reason: string;
    text: string;
    /** The content pillar it was written for; null when the shop has none. */
    pillar?: string | null;
}

/** What the bot read to write this week's Gợi ý. */
export interface IMarketingPostSuggestContext {
    shopName: string;
    knowledge: { title: string; content: string }[];
    offers: { name: string; text: string }[];
    questions: string[];
    shoppingDays: string[];
    /** The shop's content profile block; '' when it has none. */
    profile: string;
    /** Trụ cột nội dung names, and the one furthest under its target. */
    pillars: string[];
    missingPillar: string | null;
    /** One Dịp sắp tới the post is for, as "Tết Dương lịch (1/1)". */
    occasion?: string | null;
}
