import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';
import { ENUM_MARKETING_TODO } from '../enums/marketing-overview.enum';
import { IMarketingSendRules } from './marketing-send.interface';

/** The instants every Tổng quan number is measured against. */
export interface IMarketingOverviewWindow {
    workspaceId: string;
    now: Date;
    /** Length of the chosen range, in days. */
    days: number;
    /**
     * The shop's calendar day a send made at `now` goes out on (tomorrow
     * after sending hours), "yyyy-MM-dd".
     */
    today: string;
    /** The workspace's send rules, so a row counts what its send reaches. */
    rules: IMarketingSendRules;
}

export interface IMarketingOverviewStageRow {
    stage: ENUM_CUSTOMER_JOURNEY_STAGE;
    current: number;
    previous: number;
}

export interface IMarketingOverviewMoveRow {
    from: ENUM_CUSTOMER_JOURNEY_STAGE;
    to: ENUM_CUSTOMER_JOURNEY_STAGE;
    count: number;
}

/** Customers now at a stage, by the channel they first wrote from. */
export interface IMarketingOverviewFunnelRow {
    platform: ENUM_ACCOUNT_TYPE;
    stage: ENUM_CUSTOMER_JOURNEY_STAGE;
    count: number;
}

/** Customers a row is about, and how many of them must not get offers. */
export interface IMarketingOverviewTodoCount {
    count: number;
    excluded: number;
}

/** Point-in-time counts over the workspace's live customers. */
export interface IMarketingOverviewNowRow {
    total: number;
    dormant: number;
    paused: number;
    todos: Record<ENUM_MARKETING_TODO, IMarketingOverviewTodoCount>;
    /** Customers in any row, each counted once. */
    todoTotal: IMarketingOverviewTodoCount;
}

export interface IMarketingOverviewOptOutRow {
    current: number;
    previous: number;
}

/** Offers sent, offers replied to and orders after an offer, this range and the one before. */
export interface IMarketingOverviewResultsRow {
    sent: IMarketingOverviewOptOutRow;
    replied: IMarketingOverviewOptOutRow;
    orders: IMarketingOverviewOptOutRow;
}

/**
 * The bot's own nudges to customers who asked the price and did not buy,
 * this range and the one before.
 */
export interface IMarketingOverviewNudgesRow {
    /** Some agent in the workspace has the switch on. */
    enabled: boolean;
    sent: IMarketingOverviewOptOutRow;
    /** The customer wrote within 24 hours of the nudge. */
    replied: IMarketingOverviewOptOutRow;
    /** A confirmed order or booking within 7 days of the nudge. */
    orders: IMarketingOverviewOptOutRow;
    /** Dropped: the customer wrote first, or the bot saw no need. */
    notNeeded: IMarketingOverviewOptOutRow;
}
