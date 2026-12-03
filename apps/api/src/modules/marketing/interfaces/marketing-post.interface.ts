import { MarketingDraftLanguage } from '../constants/marketing-draft.constant';
import {
    ENUM_MARKETING_DRAFT_REWRITE,
    ENUM_MARKETING_DRAFT_TONE,
} from '../enums/marketing-draft.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { ENUM_MARKETING_POST_PLATFORM } from '../enums/marketing-post.enum';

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
