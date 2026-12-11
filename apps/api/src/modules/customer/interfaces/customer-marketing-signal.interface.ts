/**
 * One marketing signal from the classifier (#500), as apps/ai returns it:
 * already checked against the conversation and the shop's product groups.
 */
export interface ICustomerMarketingSignal {
    kind: 'interest' | 'asked_price' | 'later' | 'hostile';
    product_group?: string;
    product_group_id?: string | null;
    /** "later" only: 60 or 90. */
    defer_days?: number | null;
    /** Position in the messages sent to the classifier. */
    message_index: number;
    /** The customer's words, the "why" on the event. */
    quote?: string;
}

/** The Customer and conversation the signals were read from. */
export interface ICustomerMarketingSignalTarget {
    customerId: string;
    workspaceId: string;
    conversationId: string;
    /** The messages sent to the classifier, in the same order. */
    messages: { id: string; dateSent: Date }[];
}

/** A product group as the classifier sees it. */
export interface ICustomerMarketingSignalProductGroup {
    id: string;
    name: string;
}

/**
 * A tool call the classifier read as a booking or an order the shop's system
 * accepted, as apps/ai returns it: already checked against the tool calls.
 */
export interface ICustomerPurchaseSignal {
    /** Position in the tool calls sent to the classifier. */
    tool_call_index: number;
    /** The tool's booking or order code; empty when it gave none. */
    code?: string;
    summary?: string;
}

/**
 * A sale the customer closed in chat with no tool placing it, as apps/ai
 * returns it: already checked to point at a customer message.
 */
export interface ICustomerChatPurchaseSignal {
    /** Position in the messages sent to the classifier. */
    message_index: number;
    /**
     * Its place among the separate orders that message closed, from 1; an
     * older AI service sends none, which counts as 1.
     */
    order_no?: number;
    /** The customer's words that close the sale. */
    quote?: string;
    summary?: string;
    product_group?: string;
    product_group_id?: string | null;
    /** The classifier is sure the customer bought. */
    sure?: boolean;
}

/** A tool call that succeeded in the conversation, as the classifier sees it. */
export interface ICustomerClassifierToolCall {
    id: string;
    createdAt: Date;
    /** The action's name, e.g. create_reservation. */
    name: string;
    /** The arguments as JSON, cut short. */
    input: string;
    /** What the tool returned, or its error when it failed, cut short. */
    output: string;
    status: 'success' | 'error' | 'timeout';
}
