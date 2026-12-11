import { ORDER_IMPORT_INVALID_REASONS } from '../constants/order.constant';
import { ENUM_ORDER_SOURCE, ENUM_ORDER_STATUS } from '../enums/order.enum';

export interface IOrderItemInput {
    name: string;
    productGroupId?: string | null;
    quantity: number;
    unitPrice?: number | null;
}

export interface IOrderCreate {
    customerId: string;
    code?: string;
    items: IOrderItemInput[];
    total?: number;
    currency?: string;
    status: ENUM_ORDER_STATUS.PENDING | ENUM_ORDER_STATUS.CONFIRMED;
    source: ENUM_ORDER_SOURCE;
    orderedAt?: Date;
    note?: string;
    conversationId?: string;
}

export interface IOrderUpdate {
    code?: string;
    items?: IOrderItemInput[];
    total?: number;
    orderedAt?: Date;
    note?: string | null;
}

export interface IProductGroupInput {
    name?: string;
    defaultRepurchaseDays?: number | null;
    link?: string | null;
}

/** What a customer's confirmed orders add up to. */
export interface IOrderCustomerSummary {
    confirmedOrders: number;
    totalSpent: number;
    lastOrderedAt: Date | null;
}

/** What a group's confirmed orders add up to, for the groups tab. */
export interface IProductGroupStats {
    confirmedOrders: number;
    customers: number;
    // Gaps of a day or more between a customer's orders, what the cycle learns from.
    repurchasePairs: number;
}

export interface IOrderCreateOptions {
    // An import refreshes the learned cycles once at the end instead.
    refreshCycles?: boolean;
}

/** An order the bot noted in chat, as the AI service sends it. */
export interface IOrderChatDraft {
    items: IOrderItemInput[];
    total?: number;
    note?: string;
    conversationId?: string;
}

/** One CSV row after the operator mapped the columns. */
export interface IOrderImportRow {
    code?: string;
    phone?: string;
    name?: string;
    item?: string;
    group?: string;
    quantity?: string;
    unitPrice?: string;
    total?: string;
    orderedAt?: string;
    status?: ENUM_ORDER_STATUS.PENDING | ENUM_ORDER_STATUS.CONFIRMED;
}

export type OrderImportInvalidReason =
    (typeof ORDER_IMPORT_INVALID_REASONS)[number];

export interface IOrderImportResult {
    dryRun: boolean;
    orders: number;
    skipped: number;
    newCustomers: number;
    newGroups: string[];
    invalidRows: { row: number; reason: OrderImportInvalidReason }[];
}

/** A booking or order a tool placed in chat, as the classifier read it. */
export interface IOrderToolPurchase {
    conversationId: string;
    /** The tool's booking or order code; empty when it gave none. */
    code: string;
    /** What was booked or ordered, in the conversation's language. */
    summary: string;
    /** When the tool call ran. */
    orderedAt: Date;
}

/** A sale the customer closed in chat with no tool, as the classifier read it. */
export interface IOrderChatPurchase {
    conversationId: string;
    /** What the customer bought, in the conversation's language. */
    summary: string;
    /** The customer's words that close the sale. */
    quote?: string;
    /** The product group the classifier picked, or null. */
    productGroupId?: string | null;
    /** When the customer sent that message. */
    orderedAt: Date;
    /**
     * Its place among the separate orders that message closed, from 1 ("1
     * hộp cho chị, 1 hộp gửi bạn chị" closes 2).
     */
    orderNo: number;
    /** The classifier is sure: it counts as bought without staff. */
    sure: boolean;
}
