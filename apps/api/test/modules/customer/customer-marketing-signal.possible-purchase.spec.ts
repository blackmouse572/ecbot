import { CustomerMarketingSignalService } from '../../../src/modules/customer/services/customer-marketing-signal.service';
import { OrderService } from '../../../src/modules/order/services/order.service';

// A sale the customer closed in chat with no tool placing it ("ok chị lấy 2
// hộp") becomes a possible purchase: a PENDING order staff confirm.
describe('CustomerMarketingSignalService possible purchase', () => {
    const orderService = { recordPossiblePurchase: jest.fn() };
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
    const target = {
        customerId: 'cust-1',
        workspaceId: 'w1',
        conversationId: 'conv-1',
        messages: [
            { id: 'm0', dateSent: new Date('2026-12-10T07:00:00Z') },
            { id: 'm1', dateSent: sentAt },
        ],
    };

    beforeEach(() => {
        jest.clearAllMocks();
        orderService.recordPossiblePurchase.mockResolvedValue({ id: 'o1' });
    });

    it('records it as of the customer message', async () => {
        const recorded = await service.applyPossiblePurchase(target, {
            message_index: 1,
            quote: 'ok chị lấy 2 hộp nha em',
            summary: 'Serum B5 x2',
            product_group: 'Serum',
            product_group_id: 'pg-serum',
        });

        expect(recorded).toBe(true);
        expect(orderService.recordPossiblePurchase).toHaveBeenCalledWith(
            'cust-1',
            {
                conversationId: 'conv-1',
                summary: 'Serum B5 x2',
                quote: 'ok chị lấy 2 hộp nha em',
                productGroupId: 'pg-serum',
                orderedAt: sentAt,
            }
        );
    });

    it('records nothing without one or when it points at no message', async () => {
        expect(await service.applyPossiblePurchase(target, null)).toBe(false);
        expect(await service.applyPossiblePurchase(target, undefined)).toBe(
            false
        );
        expect(
            await service.applyPossiblePurchase(target, {
                message_index: 5,
                summary: 'x',
            })
        ).toBe(false);
        expect(orderService.recordPossiblePurchase).not.toHaveBeenCalled();
    });

    it('says nothing was recorded when the conversation already had an order', async () => {
        orderService.recordPossiblePurchase.mockResolvedValue(null);

        expect(
            await service.applyPossiblePurchase(target, {
                message_index: 1,
                summary: 'Serum B5 x2',
            })
        ).toBe(false);
    });

    it('logs a failure and carries on', async () => {
        orderService.recordPossiblePurchase.mockRejectedValue(
            new Error('boom')
        );

        expect(
            await service.applyPossiblePurchase(target, {
                message_index: 1,
                summary: 'Serum B5 x2',
            })
        ).toBe(false);
    });
});
