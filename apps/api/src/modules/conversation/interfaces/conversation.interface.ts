import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';

export interface IConversationCustomerSummary {
    customerId: string;
    conversationCount: number;
    /** Distinct account types (ENUM_ACCOUNT_TYPE values) the customer talked on. */
    channels: string[];
    lastMessageAt: Date | null;
}

/** The conversations list filters on the conversation's customer. */
export interface IConversationCustomerFilter {
    stages?: ENUM_CUSTOMER_JOURNEY_STAGE[];
    tagIds?: string[];
}

/** Chờ bạn conversations of one channel and agent pair. */
export interface IConversationWaitingCount {
    accountId: string;
    chatbotId: string;
    count: number;
}

/** Chờ bạn in total, per channel and per agent (Hội thoại's second sidebar). */
export interface IConversationWaitingCounts {
    waiting: number;
    accounts: { id: string; waiting: number }[];
    chatbots: { id: string; waiting: number }[];
}
