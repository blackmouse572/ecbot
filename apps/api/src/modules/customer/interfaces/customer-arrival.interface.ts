import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../enums/customer-arrival.enum';

/** What an arrival keeps beyond its label. Only the fields of its kind. */
export interface ICustomerArrivalDetail {
    // AD
    adId?: string;
    photoUrl?: string;
    videoUrl?: string;
    productId?: string;
    // AD (the post the ad promotes) and POST (the post replied under)
    postId?: string;
    // AD (WhatsApp's ad link) and POST (the live post)
    url?: string;
    // WEBSITE: the shop's site and page (path only), and who sent the
    // visitor: a referrer group ("google"), a host, or "direct".
    host?: string;
    page?: string;
    from?: string;
    paid?: boolean;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    // STORY
    story?: 'reply' | 'mention';
}

/** One arrival as read off an inbound event, before it is stored. */
export interface ICustomerArrivalSignal {
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;
    /** Groups arrivals into one row of the report (ad id, page, ref, ...). */
    key: string;
    label?: string;
    detail?: ICustomerArrivalDetail;
}

export interface ICustomerArrivalRecord {
    workspaceId: string;
    conversationId: string;
    accountId: string;
    /** The message that carried the signal; none for a reopened chat. */
    messageId?: string;
    /** None: a chat with no signal, recorded as `fallback` when it is new. */
    signal?: ICustomerArrivalSignal;
    /** What a new chat with no signal counts as. Default Nhắn thẳng. */
    fallback?: ICustomerArrivalSignal;
    /** When the conversation was created, to tell a new chat from an old one. */
    conversationCreatedAt: Date;
}

/** What the widget loader saw on the visitor's first page of the visit. */
export interface ICustomerArrivalVisit {
    host?: string;
    page?: string;
    referrer?: string;
    utmSource?: string;
    utmMedium?: string;
    utmCampaign?: string;
    /** The ad platform whose click id was on the landing page. */
    click?: string;
}

/** One row of the Khách đến từ report. */
export interface ICustomerArrivalReportRow {
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;
    key: string;
    label: string | null;
    detail: ICustomerArrivalDetail;
    /** Customers whose first arrival ever is this one, within the range. */
    newCustomers: number;
    /** Arrivals within the range. */
    conversations: number;
    /** Customers with a confirmed order in the range, credited to their
     *  latest arrival before it. */
    purchased: number;
    lastAt: Date;
    /** The channels its arrivals came in on. */
    platforms: ENUM_ACCOUNT_TYPE[];
    /** New customers per day of the range, oldest first. */
    trend: number[];
}

/** Customers list filter: arrived through any of these kinds, or this one
 *  ad, page, post or code, at any time. */
export interface ICustomerArrivalListFilter {
    kinds?: ENUM_CUSTOMER_ARRIVAL_KIND[];
    source?: { kind: ENUM_CUSTOMER_ARRIVAL_KIND; key: string };
}

export interface ICustomerArrivalKindTotal {
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;
    newCustomers: number;
    /** The same count over the range just before, for the change. */
    previousNewCustomers: number;
}

export interface ICustomerArrivalReport {
    kinds: ICustomerArrivalKindTotal[];
    rows: ICustomerArrivalReportRow[];
}
