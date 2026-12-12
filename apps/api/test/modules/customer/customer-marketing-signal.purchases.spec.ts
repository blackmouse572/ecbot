import { CustomerMarketingSignalService } from '../../../src/modules/customer/services/customer-marketing-signal.service';
import { OrderService } from '../../../src/modules/order/services/order.service';

// The classifier reads a conversation's tool calls, the failed ones marked,
// and reports the ones that placed a booking or an order; each becomes a
// purchase on the customer (Mua 1 lần).
describe('CustomerMarketingSignalService purchases', () => {
    const toolInvocationRepository = {
        findByConversation: jest.fn(),
    };
    const orderService = { recordToolPurchase: jest.fn() };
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
        toolInvocationRepository as any,
        moduleRef as any
    );

    beforeEach(() => jest.clearAllMocks());

    describe('listToolCalls', () => {
        it('returns the newest calls oldest first, with MCP text unwrapped', async () => {
            const newer = new Date('2026-12-01T12:04:30Z');
            const older = new Date('2026-12-01T12:03:08Z');
            toolInvocationRepository.findByConversation.mockResolvedValue([
                {
                    id: 'inv-2',
                    createdAt: newer,
                    actionName: 'check_availability',
                    inputArgs: { date: '2026-12-02' },
                    outputResult: { slots: [] },
                    status: 'SUCCESS',
                },
                {
                    id: 'inv-1',
                    createdAt: older,
                    actionName: 'create_reservation',
                    inputArgs: { partySize: 10 },
                    outputResult: [{ text: '{"code":"MOC-WNF5"}' }],
                    status: 'SUCCESS',
                },
            ]);

            const calls = await service.listToolCalls('conv-1');

            expect(
                toolInvocationRepository.findByConversation
            ).toHaveBeenCalledWith('conv-1', 30);
            expect(calls).toEqual([
                {
                    id: 'inv-1',
                    createdAt: older,
                    name: 'create_reservation',
                    input: '{"partySize":10}',
                    output: '{"code":"MOC-WNF5"}',
                    status: 'success',
                },
                {
                    id: 'inv-2',
                    createdAt: newer,
                    name: 'check_availability',
                    input: '{"date":"2026-12-02"}',
                    output: '{"slots":[]}',
                    status: 'success',
                },
            ]);
        });

        it('cuts long input and output short', async () => {
            toolInvocationRepository.findByConversation.mockResolvedValue([
                {
                    id: 'inv-1',
                    createdAt: new Date(),
                    actionName: 'x',
                    inputArgs: { a: 'i'.repeat(5000) },
                    outputResult: 'o'.repeat(9000),
                    status: 'SUCCESS',
                },
            ]);

            const [call] = await service.listToolCalls('conv-1');

            expect(call.input.length).toBe(1000);
            expect(call.output.length).toBe(4000);
        });

        // A failed create_order is what should make the classifier unsure,
        // so failed calls go too, with the error in place of the output.
        it.each([
            ['ERROR', 'error'],
            ['TIMEOUT', 'timeout'],
        ])('marks a %s call and sends its error', async (status, sent) => {
            toolInvocationRepository.findByConversation.mockResolvedValue([
                {
                    id: 'inv-1',
                    createdAt: new Date(),
                    actionName: 'create_order',
                    inputArgs: { qty: 2 },
                    outputResult: null,
                    status,
                    errorMessage: 'POS rejected the order',
                },
            ]);

            const [call] = await service.listToolCalls('conv-1');

            expect(call).toEqual(
                expect.objectContaining({
                    name: 'create_order',
                    status: sent,
                    output: 'POS rejected the order',
                })
            );
        });
    });

    describe('applyPurchases', () => {
        const ranAt = new Date('2026-12-01T12:03:08Z');
        const toolCalls = [
            {
                id: 'inv-1',
                createdAt: ranAt,
                name: 'create_reservation',
                input: '',
                output: '',
                status: 'success' as const,
            },
        ];

        it('records each purchase as of its tool call', async () => {
            const applied = await service.applyPurchases(
                'cust-1',
                'conv-1',
                toolCalls,
                [{ tool_call_index: 0, code: 'MOC-WNF5', summary: 'Đặt bàn' }]
            );

            expect(applied).toBe(1);
            expect(orderService.recordToolPurchase).toHaveBeenCalledWith(
                'cust-1',
                {
                    conversationId: 'conv-1',
                    code: 'MOC-WNF5',
                    summary: 'Đặt bàn',
                    orderedAt: ranAt,
                }
            );
        });

        it('skips a purchase that points at no tool call', async () => {
            const applied = await service.applyPurchases(
                'cust-1',
                'conv-1',
                toolCalls,
                [{ tool_call_index: 3 }]
            );

            expect(applied).toBe(0);
            expect(orderService.recordToolPurchase).not.toHaveBeenCalled();
        });

        it('skips a purchase that points at a failed tool call', async () => {
            const applied = await service.applyPurchases(
                'cust-1',
                'conv-1',
                [{ ...toolCalls[0], status: 'error' as const }],
                [{ tool_call_index: 0, code: 'MOC-WNF5' }]
            );

            expect(applied).toBe(0);
            expect(orderService.recordToolPurchase).not.toHaveBeenCalled();
        });

        it('logs a failed purchase and keeps going', async () => {
            orderService.recordToolPurchase.mockRejectedValueOnce(
                new Error('boom')
            );

            const applied = await service.applyPurchases(
                'cust-1',
                'conv-1',
                toolCalls,
                [{ tool_call_index: 0 }, { tool_call_index: 0 }]
            );

            expect(applied).toBe(1);
            expect(orderService.recordToolPurchase).toHaveBeenLastCalledWith(
                'cust-1',
                // No summary: the tool's name says what it was.
                expect.objectContaining({
                    code: '',
                    summary: 'create_reservation',
                })
            );
        });
    });
});
