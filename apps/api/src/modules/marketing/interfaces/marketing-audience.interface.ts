import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_MARKETING_TODO } from '../enums/marketing-overview.enum';
import { IMarketingSendRules } from './marketing-send.interface';
import {
    ENUM_MARKETING_AUDIENCE_EXCLUSION,
    ENUM_MARKETING_AUDIENCE_FIELD,
    ENUM_MARKETING_AUDIENCE_MATCH,
    ENUM_MARKETING_AUDIENCE_OPERATOR,
} from '../enums/marketing-audience.enum';

export interface IMarketingAudienceCondition {
    field: ENUM_MARKETING_AUDIENCE_FIELD;
    operator: ENUM_MARKETING_AUDIENCE_OPERATOR;
    values?: string[];
    number?: number;
}

/**
 * A "Việc nên làm" preset, or conditions joined by Tất cả / Bất kỳ, less
 * the customers the shop unticked in the send drawer, or only the ones it
 * ticked again after unticking everyone.
 */
export type IMarketingAudience = (
    | { preset: ENUM_MARKETING_TODO }
    | {
          match: ENUM_MARKETING_AUDIENCE_MATCH;
          conditions: IMarketingAudienceCondition[];
      }
) & { excludedCustomerIds?: string[]; onlyCustomerIds?: string[] };

/** Narrows a reached-customers page: one channel or page, a name. */
export interface IMarketingAudienceCustomerFilter {
    platform?: ENUM_ACCOUNT_TYPE;
    /** A page (account) the customer wrote to. */
    accountId?: string;
    search?: string;
}

/** Whose customers, as of when, and under which send rules. */
export interface IMarketingAudienceWindow {
    workspaceId: string;
    now: Date;
    /**
     * The shop's calendar day a send made at `now` goes out on (tomorrow
     * after sending hours), "yyyy-MM-dd".
     */
    today: string;
    rules: IMarketingSendRules;
}

/** A piece of SQL and the values bound to its `?` placeholders, in order. */
export interface IMarketingSql {
    sql: string;
    params: unknown[];
}

export interface IMarketingAudiencePreviewRow {
    /** Customers who match, by the reason they are left out (null: reached). */
    reasons: {
        reason: ENUM_MARKETING_AUDIENCE_EXCLUSION | null;
        count: number;
    }[];
    channels: { platform: ENUM_ACCOUNT_TYPE; count: number }[];
    pages: {
        accountId: string;
        name: string;
        platform: ENUM_ACCOUNT_TYPE;
        count: number;
    }[];
}
