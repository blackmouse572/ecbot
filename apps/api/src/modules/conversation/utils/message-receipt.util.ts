import {
    ENUM_MESSAGE_DIRECTION,
    ENUM_MESSAGE_RECEIPT,
    ENUM_MESSAGE_STATUS,
} from '../enums/message.enum';

/**
 * Whether the customer received or saw one of our messages: it did once the
 * conversation's watermark reached the time it was sent. Older messages with
 * no status were sent before statuses existed, so they count as sent.
 */
export function messageReceipt(
    message: {
        direction: ENUM_MESSAGE_DIRECTION;
        status?: ENUM_MESSAGE_STATUS;
        dateSent: Date;
    },
    conversation?: { customerDeliveredAt?: Date; customerReadAt?: Date }
): ENUM_MESSAGE_RECEIPT | undefined {
    if (message.direction !== ENUM_MESSAGE_DIRECTION.OUTBOUND) return undefined;
    if (message.status && message.status !== ENUM_MESSAGE_STATUS.SENT)
        return undefined;
    const sentAt = new Date(message.dateSent).getTime();
    const reached = (watermark?: Date) =>
        !!watermark && new Date(watermark).getTime() >= sentAt;
    if (reached(conversation?.customerReadAt)) return ENUM_MESSAGE_RECEIPT.READ;
    if (reached(conversation?.customerDeliveredAt))
        return ENUM_MESSAGE_RECEIPT.DELIVERED;
    return undefined;
}
