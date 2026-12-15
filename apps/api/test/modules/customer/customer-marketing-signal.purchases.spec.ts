import { CustomerMarketingSignalService } from '../../../src/modules/customer/services/customer-marketing-signal.service';
import { OrderService } from '../../../src/modules/order/services/order.service';

// The classifier reads the tool calls that succeeded in a conversation and
// reports the ones that placed a booking or an order; each becomes a
// purchase on the customer (Mua 1 lần).
describe('CustomerMarketingSignalService purchases', () => {
    const toolInvocationRepository = {
        findSuccessfulByConversation: jest.fn(),
    };
    const orderService = {
        recordToolPurchase: jest.fn(),
        recordChatSale: jest.fn(),
    };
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
        it('returns the newest successful calls oldest first, with MCP text unwrapped', async () => {
            const newer = new Date('2026-12-01T12:04:30Z');
            const older = new Date('2026-12-01T12:03:08Z');
            toolInvocationRepository.findSuccessfulByConversation.mockResolvedValue(
                [
                    {
                        id: 'inv-2',
                        createdAt: newer,
                        actionName: 'check_availability',
                        inputArgs: { date: '2026-12-02' },
                        outputResult: { slots: [] },
                    },
                    {
                        id: 'inv-1',
                        createdAt: older,
                        actionName: 'create_reservation',
                        inputArgs: { partySize: 10 },
                        outputResult: [{ text: '{"code":"MOC-WNF5"}' }],
                    },
                ]
            );

            const calls = await service.listToolCalls('conv-1');

            expect(
                toolInvocationRepository.findSuccessfulByConversation
            ).toHaveBeenCalledWith('conv-1', 20);
            expect(calls).toEqual([
                {
                    id: 'inv-1',
                    createdAt: older,
                    name: 'create_reservation',
                    input: '{"partySize":10}',
                    output: '{"code":"MOC-WNF5"}',
                },
                {
                    id: 'inv-2',
                    createdAt: newer,
                    name: 'check_availability',
                    input: '{"date":"2026-12-02"}',
                    output: '{"slots":[]}',
                },
            ]);
        });

        it('cuts long input and output short', async () => {
            toolInvocationRepository.findSuccessfulByConversation.mockResolvedValue(
                [
                    {
                        id: 'inv-1',
                        createdAt: new Date(),
                        actionName: 'x',
                        inputArgs: { a: 'i'.repeat(2000) },
                        outputResult: 'o'.repeat(5000),
                    },
                ]
            );

            const [call] = await service.listToolCalls('conv-1');

            expect(call.input.length).toBe(500);
            expect(call.output.length).toBe(1000);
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

    describe('applyChatSale', () => {
        const messages = [
            { dateSent: new Date('2026-12-01T10:00:00Z'), text: 'giá sao em' },
            {
                dateSent: new Date('2026-12-01T10:05:00Z'),
                text: 'lấy 2 hộp nha',
            },
        ];

        it('records a clear sale at the time of its message', async () => {
            orderService.recordChatSale.mockResolvedValueOnce(true);
            const applied = await service.applyChatSale(
                'c1',
                'conv-1',
                messages,
                {
                    message_index: 1,
                    confidence: 'clear',
                    summary: '2 hộp serum',
                }
            );

            expect(applied).toBe(1);
            expect(orderService.recordChatSale).toHaveBeenCalledWith('c1', {
                conversationId: 'conv-1',
                summary: '2 hộp serum',
                sure: true,
                orderedAt: messages[1].dateSent,
                quote: 'lấy 2 hộp nha',
            });
        });

        it('passes a maybe sale as not sure', async () => {
            await service.applyChatSale('c1', 'conv-1', messages, {
                message_index: 0,
                confidence: 'maybe',
                summary: 'Bộ chăn ga',
            });

            expect(orderService.recordChatSale).toHaveBeenCalledWith(
                'c1',
                expect.objectContaining({ sure: false })
            );
        });

        it('records nothing without a sale, a message or a summary', async () => {
            await service.applyChatSale('c1', 'conv-1', messages, null);
            await service.applyChatSale('c1', 'conv-1', messages, {
                message_index: 5,
                confidence: 'clear',
                summary: 'x',
            });
            await service.applyChatSale('c1', 'conv-1', messages, {
                message_index: 0,
                confidence: 'clear',
                summary: ' ',
            });

            expect(orderService.recordChatSale).not.toHaveBeenCalled();
        });

        // The repeat guard, an order already there or an unknown customer:
        // no purchase, so the "asked price" nudge must still be considered.
        it('returns 0 when the order service skipped the sale', async () => {
            orderService.recordChatSale.mockResolvedValueOnce(false);

            await expect(
                service.applyChatSale('c1', 'conv-1', messages, {
                    message_index: 0,
                    confidence: 'clear',
                    summary: 'x',
                })
            ).resolves.toBe(0);
        });

        it('returns 0 when recording fails', async () => {
            orderService.recordChatSale.mockRejectedValueOnce(new Error('db'));

            await expect(
                service.applyChatSale('c1', 'conv-1', messages, {
                    message_index: 0,
                    confidence: 'clear',
                    summary: 'x',
                })
            ).resolves.toBe(0);
        });
    });
});
