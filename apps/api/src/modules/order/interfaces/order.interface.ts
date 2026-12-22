import { ORDER_IMPORT_INVALID_REASONS } from '../constants/order.constant';
import {
    ENUM_ORDER_DELIVERY_STATUS,
    ENUM_ORDER_SOURCE,
    ENUM_ORDER_STATUS,
} from '../enums/order.enum';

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
    phone?: string;
    address?: string;
}

export interface IOrderUpdate {
    code?: string;
    items?: IOrderItemInput[];
    total?: number;
    orderedAt?: Date;
    note?: string | null;
    phone?: string | null;
    address?: string | null;
    deliveryStatus?: ENUM_ORDER_DELIVERY_STATUS;
}

/** A number taken for a generated order code, and the prefix it goes with. */
export interface IOrderCodeNumber {
    number: number;
    prefix: string;
}

export interface IOrderSettingsUpdate {
    enabled?: boolean;
    codePrefix?: string;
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

/** A sale the classifier read from the chat itself. */
export interface IOrderChatSale {
    conversationId: string;
    /** What was bought or booked, in the conversation's language. */
    summary: string;
    /** Clear: a purchase. Otherwise a draft for staff to confirm. */
    sure: boolean;
    /** When the message that shows the sale was sent. */
    orderedAt: Date;
    /** That message's text, kept on a maybe draft so staff see why. */
    quote?: string | null;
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

/** An order the bot saved from chat (save_order), before any order tool. */
export interface IOrderBotSave {
    items: { name: string; quantity: number; unitPrice?: number | null }[];
    phone?: string;
    address?: string;
    note?: string;
    conversationId?: string;
    /** The agent closes orders itself ("Agent tự chốt đơn"). */
    close: boolean;
    /** The bot was not sure of the items or prices. */
    unsure?: boolean;
    /** Code of an order the bot saved earlier in this chat, to replace it. */
    replaceCode?: string;
    /** The agent's language, for the team's notification. */
    language?: string;
}
