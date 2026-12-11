import { CustomerMarketingSignalService } from '../../../src/modules/customer/services/customer-marketing-signal.service';
import { OrderService } from '../../../src/modules/order/services/order.service';

// Sales the customer closed in chat with no tool placing them ("ok chị lấy
// 2 hộp") become orders: bought when the classifier is sure, pending for
// staff when not. A chat can close several, each its own order.
describe('CustomerMarketingSignalService chat purchases', () => {
    const orderService = { recordChatPurchase: jest.fn() };
    const moduleRef = {
        get: jest.fn((token: unknown) =>
            token === OrderService ? orderService : undefined
        ),
    };
    const service = new CustomerMarketingSignalService(
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        moduleRef as any
    );

    const sentAt = new Date('2026-12-10T12:05:00Z');
    const laterAt = new Date('2027-01-08T03:00:00Z');
    const target = {
        customerId: 'cust-1',
        workspaceId: 'w1',
        conversationId: 'conv-1',
        messages: [
            { id: 'm0', dateSent: new Date('2026-12-10T07:00:00Z') },
            { id: 'm1', dateSent: sentAt },
            { id: 'm2', dateSent: laterAt },
        ],
    };

    beforeEach(() => {
        jest.clearAllMocks();
        orderService.recordChatPurchase.mockResolvedValue({ id: 'o1' });
    });

    it('records each one as of its customer message', async () => {
        const recorded = await service.applyChatPurchases(target, [
            {
                message_index: 1,
                order_no: 1,
                quote: 'ok chị lấy 2 hộp nha em',
                summary: 'Serum B5 x2',
                product_group: 'Serum',
                product_group_id: 'pg-serum',
                sure: true,
            },
            {
                message_index: 2,
                summary: 'Serum B5 x1',
            },
        ]);

        expect(recorded).toBe(2);
        expect(orderService.recordChatPurchase).toHaveBeenNthCalledWith(
            1,
            'cust-1',
            {
                conversationId: 'conv-1',
                summary: 'Serum B5 x2',
                quote: 'ok chị lấy 2 hộp nha em',
                productGroupId: 'pg-serum',
                orderedAt: sentAt,
                orderNo: 1,
                sure: true,
            }
        );
        // A missing place counts as the first; a missing sure as unsure.
        expect(orderService.recordChatPurchase).toHaveBeenNthCalledWith(
            2,
            'cust-1',
            expect.objectContaining({
                orderedAt: laterAt,
                orderNo: 1,
                sure: false,
            })
        );
    });

    it('records two orders closed in one message by their place in it', async () => {
        await service.applyChatPurchases(target, [
            { message_index: 1, order_no: 1, summary: 'Serum B5 x1' },
            { message_index: 1, order_no: 2, summary: 'Serum B5 x1 gửi Huế' },
        ]);

        expect(
            orderService.recordChatPurchase.mock.calls.map(
                ([, purchase]) => purchase.orderNo
            )
        ).toEqual([1, 2]);
    });

    it('skips one that points at no message or repeats a place', async () => {
        const recorded = await service.applyChatPurchases(target, [
            { message_index: 5, summary: 'x' },
            { message_index: 1, order_no: 1, summary: 'Serum B5 x2' },
            { message_index: 1, order_no: 1, summary: 'Serum B5 x2' },
        ]);

        expect(recorded).toBe(1);
        expect(orderService.recordChatPurchase).toHaveBeenCalledTimes(1);
    });

    it('records nothing without any', async () => {
        expect(await service.applyChatPurchases(target, null)).toBe(0);
        expect(await service.applyChatPurchases(target, undefined)).toBe(0);
        expect(await service.applyChatPurchases(target, [])).toBe(0);
        expect(orderService.recordChatPurchase).not.toHaveBeenCalled();
    });

    it('counts only the orders added or confirmed', async () => {
        orderService.recordChatPurchase.mockResolvedValueOnce(null);

        expect(
            await service.applyChatPurchases(target, [
                { message_index: 1, summary: 'Serum B5 x2' },
                { message_index: 2, summary: 'Serum B5 x1' },
            ])
        ).toBe(1);
    });

    it('logs a failure and carries on with the next one', async () => {
        orderService.recordChatPurchase.mockRejectedValueOnce(
            new Error('boom')
        );

        expect(
            await service.applyChatPurchases(target, [
                { message_index: 1, summary: 'Serum B5 x2' },
                { message_index: 2, summary: 'Serum B5 x1' },
            ])
        ).toBe(1);
        expect(orderService.recordChatPurchase).toHaveBeenCalledTimes(2);
    });
});
