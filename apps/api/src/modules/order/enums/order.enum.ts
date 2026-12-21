export enum ENUM_ORDER_STATUS {
    // "Chờ xác nhận": drafted by the bot in chat, waiting for an operator.
    PENDING = 'PENDING',
    CONFIRMED = 'CONFIRMED',
    CANCELLED = 'CANCELLED',
}

export enum ENUM_ORDER_SOURCE {
    CHAT = 'CHAT',
    MANUAL = 'MANUAL',
    IMPORT = 'IMPORT',
    // The agent's save_order tool ("Bot ghi đơn" / "Bot chốt").
    BOT = 'BOT',
}

// Whether the shop has handed a confirmed order over ("Đã giao").
export enum ENUM_ORDER_DELIVERY_STATUS {
    NOT_DELIVERED = 'NOT_DELIVERED',
    DELIVERED = 'DELIVERED',
}
