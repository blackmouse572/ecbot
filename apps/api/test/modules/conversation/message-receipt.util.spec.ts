import {
    ENUM_MESSAGE_DIRECTION,
    ENUM_MESSAGE_RECEIPT,
    ENUM_MESSAGE_STATUS,
} from '../../../src/modules/conversation/enums/message.enum';
import { messageReceipt } from '../../../src/modules/conversation/utils/message-receipt.util';

const sent = (at: string, extra: object = {}) => ({
    direction: ENUM_MESSAGE_DIRECTION.OUTBOUND,
    status: ENUM_MESSAGE_STATUS.SENT,
    dateSent: new Date(at),
    ...extra,
});

describe('messageReceipt', () => {
    const conversation = {
        customerDeliveredAt: new Date('2026-12-08T11:00:00Z'),
        customerReadAt: new Date('2026-12-08T10:00:00Z'),
    };

    it('is READ up to the read watermark', () => {
        expect(messageReceipt(sent('2026-12-08T10:00:00Z'), conversation)).toBe(
            ENUM_MESSAGE_RECEIPT.READ
        );
    });

    it('is DELIVERED between the read and delivery watermarks', () => {
        expect(messageReceipt(sent('2026-12-08T10:30:00Z'), conversation)).toBe(
            ENUM_MESSAGE_RECEIPT.DELIVERED
        );
    });

    it('is undefined after both watermarks', () => {
        expect(
            messageReceipt(sent('2026-12-08T12:00:00Z'), conversation)
        ).toBeUndefined();
    });

    it('is undefined for inbound, pending or failed messages', () => {
        const at = '2026-12-08T09:00:00Z';
        for (const extra of [
            { direction: ENUM_MESSAGE_DIRECTION.INBOUND },
            { status: ENUM_MESSAGE_STATUS.PENDING },
            { status: ENUM_MESSAGE_STATUS.FAILED },
        ]) {
            expect(
                messageReceipt(sent(at, extra), conversation)
            ).toBeUndefined();
        }
    });

    it('is undefined without a conversation or watermarks', () => {
        expect(messageReceipt(sent('2026-12-08T09:00:00Z'))).toBeUndefined();
        expect(
            messageReceipt(sent('2026-12-08T09:00:00Z'), {})
        ).toBeUndefined();
    });
});
