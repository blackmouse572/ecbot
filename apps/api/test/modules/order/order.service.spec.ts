import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import {
    ENUM_ORDER_SOURCE,
    ENUM_ORDER_STATUS,
} from 'src/modules/order/enums/order.enum';
import { OrderService } from 'src/modules/order/services/order.service';
import { ProductGroupService } from 'src/modules/order/services/product-group.service';

describe('OrderService', () => {
    const workspaceId = 'w1';
    const customer = {
        id: 'c1',
        name: 'Lan',
        phone: '0901234567',
        workspace: { id: workspaceId },
    };

    const orderRepository = {
        find: jest.fn(),
        findOne: jest.fn(),
        exists: jest.fn(),
        create: jest.fn(),
        save: jest.fn(),
        getTotal: jest.fn(),
        replaceItems: jest.fn(),
    };
    const productGroupRepository = { find: jest.fn() };
    const customerRepository = { findOne: jest.fn() };
    const productGroupService = {
        refreshLearnedCycles: jest.fn(),
        findAll: jest.fn(),
        matchItemName: ProductGroupService.prototype.matchItemName,
    };
    const customerMarketingService = {
        onOrderConfirmed: jest.fn(),
        onOrderCancelled: jest.fn(),
        setStage: jest.fn(),
    };
    const featureFlagService = {
        isEnabled: jest.fn(async (): Promise<boolean> => true),
    };

    const service = new OrderService(
        orderRepository as any,
        productGroupRepository as any,
        customerRepository as any,
        productGroupService as any,
        customerMarketingService as any,
        featureFlagService as any
    );

    const order = (extra: Record<string, any> = {}) => ({
        id: 'o1',
        code: 'DH-261110-AB12',
        customer,
        status: ENUM_ORDER_STATUS.PENDING,
        source: ENUM_ORDER_SOURCE.CHAT,
        total: 0,
        currency: 'VND',
        orderedAt: new Date('2026-11-10T00:00:00Z'),
        items: { getItems: () => [{ productGroup: { id: 'g1' } }] },
        ...extra,
    });

    beforeEach(() => {
        jest.clearAllMocks();
        customerRepository.findOne.mockResolvedValue(customer);
        productGroupRepository.find.mockResolvedValue([{ id: 'g1' }]);
        orderRepository.exists.mockResolvedValue(false);
        orderRepository.create.mockImplementation(async data => ({
            id: 'o1',
            ...data,
            items: { getItems: () => [{ productGroup: { id: 'g1' } }] },
        }));
        orderRepository.save.mockImplementation(async e => e);
        productGroupService.findAll.mockResolvedValue([
            { id: 'g1', name: 'Kem chống nắng' },
        ]);
    });

    describe('create', () => {
        it('sums the items when no total is given and generates a code', async () => {
            const created = await service.create(workspaceId, {
                customerId: 'c1',
                items: [
                    {
                        name: 'Kem chống nắng',
                        productGroupId: 'g1',
                        quantity: 2,
                        unitPrice: 150000,
                    },
                    { name: 'Túi quà', quantity: 1, unitPrice: 20000 },
                ],
                status: ENUM_ORDER_STATUS.PENDING,
                source: ENUM_ORDER_SOURCE.CHAT,
            });

            const data = orderRepository.create.mock.calls[0][0];
            expect(data.total).toBe(320000);
            expect(data.currency).toBe('VND');
            expect(data.code).toMatch(/^DH-\d{6}-[A-Z0-9]{4}$/);
            expect(created.status).toBe(ENUM_ORDER_STATUS.PENDING);
            expect(
                productGroupService.refreshLearnedCycles
            ).not.toHaveBeenCalled();
        });

        it('keeps a given total over the item sum', async () => {
            await service.create(workspaceId, {
                customerId: 'c1',
                items: [{ name: 'Serum', quantity: 1 }],
                total: 500000,
                status: ENUM_ORDER_STATUS.PENDING,
                source: ENUM_ORDER_SOURCE.IMPORT,
            });
            expect(orderRepository.create.mock.calls[0][0].total).toBe(500000);
        });

        it('confirms right away when created as CONFIRMED, through confirm', async () => {
            const onConfirmed = jest.spyOn(service, 'onConfirmed');
            const created = await service.create(workspaceId, {
                customerId: 'c1',
                items: [{ name: 'Serum', productGroupId: 'g1', quantity: 1 }],
                status: ENUM_ORDER_STATUS.CONFIRMED,
                source: ENUM_ORDER_SOURCE.MANUAL,
            });
            expect(created.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
            expect(created.confirmedAt).toBeInstanceOf(Date);
            expect(
                productGroupService.refreshLearnedCycles
            ).toHaveBeenCalledWith(['g1']);
            expect(onConfirmed).toHaveBeenCalledTimes(1);
        });

        it('rejects a customer outside the workspace', async () => {
            customerRepository.findOne.mockResolvedValue(null);
            await expect(
                service.create(workspaceId, {
                    customerId: 'c2',
                    items: [],
                    status: ENUM_ORDER_STATUS.PENDING,
                    source: ENUM_ORDER_SOURCE.MANUAL,
                })
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        it('rejects a product group outside the workspace', async () => {
            productGroupRepository.find.mockResolvedValue([]);
            await expect(
                service.create(workspaceId, {
                    customerId: 'c1',
                    items: [{ name: 'x', productGroupId: 'g9', quantity: 1 }],
                    status: ENUM_ORDER_STATUS.PENDING,
                    source: ENUM_ORDER_SOURCE.MANUAL,
                })
            ).rejects.toBeInstanceOf(BadRequestException);
        });

        it('rejects a code already used in the workspace', async () => {
            orderRepository.exists.mockResolvedValue(true);
            await expect(
                service.create(workspaceId, {
                    customerId: 'c1',
                    code: 'A-1',
                    items: [],
                    status: ENUM_ORDER_STATUS.PENDING,
                    source: ENUM_ORDER_SOURCE.MANUAL,
                })
            ).rejects.toBeInstanceOf(ConflictException);
        });
    });

    describe('confirm', () => {
        it('confirms a pending order and refreshes its groups', async () => {
            orderRepository.findOne.mockResolvedValue(order());
            const confirmed = await service.confirm('o1', workspaceId);
            expect(confirmed.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
            expect(
                productGroupService.refreshLearnedCycles
            ).toHaveBeenCalledWith(['g1']);
        });

        it('moves the customer to Mua 1 lần / Mua nhiều lần', async () => {
            orderRepository.findOne.mockResolvedValue(order());
            const confirmed = await service.confirm('o1', workspaceId);
            expect(
                customerMarketingService.onOrderConfirmed
            ).toHaveBeenCalledWith(confirmed);
        });

        it('still confirms when the marketing labels fail', async () => {
            orderRepository.findOne.mockResolvedValue(order());
            customerMarketingService.onOrderConfirmed.mockRejectedValueOnce(
                new Error('db down')
            );
            const confirmed = await service.confirm('o1', workspaceId);
            expect(confirmed.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
        });

        it('refuses an order that is not pending', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({ status: ENUM_ORDER_STATUS.CANCELLED })
            );
            await expect(
                service.confirm('o1', workspaceId)
            ).rejects.toBeInstanceOf(BadRequestException);
        });

        it('404s an order from another workspace', async () => {
            orderRepository.findOne.mockResolvedValue(null);
            await expect(
                service.confirm('o1', workspaceId)
            ).rejects.toBeInstanceOf(NotFoundException);
        });
    });

    describe('cancel', () => {
        it('refreshes the groups when a confirmed order is cancelled', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({ status: ENUM_ORDER_STATUS.CONFIRMED })
            );
            const cancelled = await service.cancel('o1', workspaceId);
            expect(cancelled.status).toBe(ENUM_ORDER_STATUS.CANCELLED);
            expect(
                productGroupService.refreshLearnedCycles
            ).toHaveBeenCalledWith(['g1']);
            expect(
                customerMarketingService.onOrderCancelled
            ).toHaveBeenCalledWith(cancelled);
        });

        it('still cancels when the last order date cannot be updated', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({ status: ENUM_ORDER_STATUS.CONFIRMED })
            );
            customerMarketingService.onOrderCancelled.mockRejectedValueOnce(
                new Error('db down')
            );
            const cancelled = await service.cancel('o1', workspaceId);
            expect(cancelled.status).toBe(ENUM_ORDER_STATUS.CANCELLED);
        });

        it('does not touch the cycle when a pending order is cancelled', async () => {
            orderRepository.findOne.mockResolvedValue(order());
            await service.cancel('o1', workspaceId);
            expect(
                productGroupService.refreshLearnedCycles
            ).not.toHaveBeenCalled();
            expect(
                customerMarketingService.onOrderCancelled
            ).not.toHaveBeenCalled();
        });
    });

    describe('update', () => {
        it('refuses to edit a cancelled order', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({ status: ENUM_ORDER_STATUS.CANCELLED })
            );
            await expect(
                service.update('o1', workspaceId, { note: 'x' })
            ).rejects.toBeInstanceOf(BadRequestException);
        });

        it('replaces items and recomputes the total', async () => {
            const existing = order();
            orderRepository.findOne.mockResolvedValue(existing);
            await service.update('o1', workspaceId, {
                items: [{ name: 'Serum', quantity: 3, unitPrice: 100000 }],
            });
            expect(orderRepository.replaceItems).toHaveBeenCalled();
            expect(existing.total).toBe(300000);
        });

        it('keeps the total when the new items carry no prices', async () => {
            const existing = order({ total: 500000 });
            orderRepository.findOne.mockResolvedValue(existing);
            await service.update('o1', workspaceId, {
                items: [{ name: 'Serum', quantity: 2 }],
            });
            expect(existing.total).toBe(500000);
        });
    });

    // The classifier read a sale the customer closed in chat with no tool: a
    // sure one counts as bought, an unsure one waits for staff. A chat can
    // hold several orders (one for the customer, one for a friend) and a
    // later repeat order, so each is its own order, found again by the
    // customer message that closed it and its place in that message.
    describe('recordChatPurchase', () => {
        const unsure = {
            conversationId: 'conv-1',
            summary: 'Kem chống nắng x2',
            quote: 'ok chị lấy 2 tuýp nha em',
            productGroupId: 'g1',
            orderedAt: new Date('2026-12-10T12:05:00Z'),
            orderNo: 1,
            sure: false,
        };
        const sure = { ...unsure, sure: true };
        const at = (place: number) =>
            new Date(unsure.orderedAt.getTime() + place - 1);

        it('keeps an unsure sale as a PENDING chat order for staff', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordChatPurchase('c1', unsure);

            // Deleted ones count too: a chat order staff deleted stays gone.
            expect(orderRepository.findOne).toHaveBeenCalledWith({
                workspace: workspaceId,
                conversationId: 'conv-1',
                orderedAt: at(1),
                source: ENUM_ORDER_SOURCE.CHAT,
            });
            const data = orderRepository.create.mock.calls[0][0];
            expect(data).toEqual(
                expect.objectContaining({
                    status: ENUM_ORDER_STATUS.PENDING,
                    source: ENUM_ORDER_SOURCE.CHAT,
                    conversationId: 'conv-1',
                    orderedAt: at(1),
                    note: 'ok chị lấy 2 tuýp nha em',
                })
            );
            expect(data.items).toEqual([
                expect.objectContaining({
                    name: 'Kem chống nắng x2',
                    productGroup: 'g1',
                    quantity: 1,
                }),
            ]);
            expect(
                customerMarketingService.onOrderConfirmed
            ).not.toHaveBeenCalled();
            expect(customerMarketingService.setStage).not.toHaveBeenCalled();
        });

        it('records a sure sale as bought without staff', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            const created = await service.recordChatPurchase('c1', sure);

            expect(created?.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
            expect(
                customerMarketingService.onOrderConfirmed
            ).toHaveBeenCalled();
        });

        // "1 hộp cho chị, 1 hộp gửi bạn chị ở Huế": two orders, one message.
        // The second gets the message's time plus one millisecond, so it is
        // found again by its place, whatever order the classifier lists them.
        it('adds a second order closed in the same message', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            const created = await service.recordChatPurchase('c1', {
                ...sure,
                summary: 'Kem chống nắng x1 gửi Huế',
                orderNo: 2,
            });

            expect(orderRepository.findOne).toHaveBeenCalledWith(
                expect.objectContaining({ orderedAt: at(2) })
            );
            expect(orderRepository.create.mock.calls[0][0].orderedAt).toEqual(
                at(2)
            );
            expect(created?.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
        });

        // Weeks later the customer buys again in the same chat: a new
        // message, so a new order, next to the first one.
        it('adds a repeat order closed in a later message', async () => {
            orderRepository.findOne.mockResolvedValue(null);
            const later = new Date('2027-01-08T03:00:00Z');

            await service.recordChatPurchase('c1', {
                ...sure,
                orderedAt: later,
            });

            expect(orderRepository.findOne).toHaveBeenCalledWith(
                expect.objectContaining({ orderedAt: later })
            );
            expect(orderRepository.create.mock.calls[0][0].orderedAt).toEqual(
                later
            );
        });

        it('keeps the place between 1 and 100', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordChatPurchase('c1', { ...sure, orderNo: 0 });
            await service.recordChatPurchase('c1', { ...sure, orderNo: 5000 });

            expect(orderRepository.findOne.mock.calls[0][0].orderedAt).toEqual(
                at(1)
            );
            expect(orderRepository.findOne.mock.calls[1][0].orderedAt).toEqual(
                at(100)
            );
        });

        it('confirms the pending one when a later read is sure', async () => {
            orderRepository.findOne.mockResolvedValue(order());

            const confirmed = await service.recordChatPurchase('c1', sure);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(confirmed?.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
        });

        it.each([
            [
                'an unsure read of a pending one',
                ENUM_ORDER_STATUS.PENDING,
                unsure,
            ],
            ['a confirmed one', ENUM_ORDER_STATUS.CONFIRMED, sure],
            ['one staff turned down', ENUM_ORDER_STATUS.CANCELLED, sure],
        ])('changes nothing for %s', async (_label, status, purchase) => {
            orderRepository.findOne.mockResolvedValue(order({ status }));

            await service.recordChatPurchase('c1', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(orderRepository.save).not.toHaveBeenCalled();
            expect(
                customerMarketingService.onOrderConfirmed
            ).not.toHaveBeenCalled();
        });

        it('changes nothing for one staff deleted', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({ deletedAt: new Date('2026-12-10T13:00:00Z') })
            );

            expect(await service.recordChatPurchase('c1', sure)).toBeNull();
            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(orderRepository.save).not.toHaveBeenCalled();
        });

        it("matches the group by name when the given one is not the shop's", async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordChatPurchase('c1', {
                ...unsure,
                productGroupId: 'g9',
            });
            expect(
                orderRepository.create.mock.calls[0][0].items[0].productGroup
            ).toBe('g1');

            orderRepository.create.mockClear();
            await service.recordChatPurchase('c1', {
                ...unsure,
                summary: 'Serum B5',
                productGroupId: null,
            });
            expect(
                orderRepository.create.mock.calls[0][0].items[0].productGroup
            ).toBeUndefined();
        });

        it('adds nothing for an unknown customer or an empty summary', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordChatPurchase('c1', {
                ...unsure,
                summary: '  ',
            });
            customerRepository.findOne.mockResolvedValue(null);
            await service.recordChatPurchase('c9', unsure);

            expect(orderRepository.create).not.toHaveBeenCalled();
        });
    });

    // The classifier read a tool call that placed a booking or an order: the
    // customer moves to Mua 1 lần without staff confirming anything.
    describe('recordToolPurchase', () => {
        const purchase = {
            conversationId: 'conv-1',
            code: 'MOC-WNF5',
            summary: 'Đặt bàn 10 người 19:00 02/12',
            orderedAt: new Date('2026-12-01T12:03:08Z'),
        };

        it('creates one CONFIRMED chat order with the tool code', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordToolPurchase('c1', purchase);

            // The same tool call: its conversation and time, deleted
            // ones included.
            expect(orderRepository.findOne).toHaveBeenCalledWith({
                workspace: workspaceId,
                conversationId: 'conv-1',
                orderedAt: purchase.orderedAt,
                source: ENUM_ORDER_SOURCE.CHAT,
            });
            const data = orderRepository.create.mock.calls[0][0];
            expect(data).toEqual(
                expect.objectContaining({
                    code: 'MOC-WNF5',
                    source: ENUM_ORDER_SOURCE.CHAT,
                    conversationId: 'conv-1',
                    orderedAt: purchase.orderedAt,
                })
            );
            expect(data.items).toEqual([
                expect.objectContaining({
                    name: 'Đặt bàn 10 người 19:00 02/12',
                    quantity: 1,
                }),
            ]);
            expect(
                customerMarketingService.onOrderConfirmed
            ).toHaveBeenCalled();
        });

        it('generates a code when the tool code is taken or missing', async () => {
            orderRepository.findOne.mockResolvedValue(null);
            orderRepository.exists.mockResolvedValueOnce(true);

            await service.recordToolPurchase('c1', purchase);
            await service.recordToolPurchase('c1', { ...purchase, code: '' });

            const codes = orderRepository.create.mock.calls.map(
                ([data]) => data.code
            );
            expect(codes[0]).toMatch(/^DH-\d{6}-[A-Z0-9]{4}$/);
            expect(codes[1]).toMatch(/^DH-\d{6}-[A-Z0-9]{4}$/);
        });

        // Two bookings in one chat, or one weeks later, are two orders.
        it('adds a second booking from another tool call in the same chat', async () => {
            orderRepository.findOne.mockResolvedValue(null);
            const later = new Date('2027-01-08T03:00:00Z');

            await service.recordToolPurchase('c1', purchase);
            await service.recordToolPurchase('c1', {
                ...purchase,
                code: 'MOC-NEW1',
                orderedAt: later,
            });

            expect(orderRepository.create).toHaveBeenCalledTimes(2);
            expect(orderRepository.create.mock.calls[1][0].code).toBe(
                'MOC-NEW1'
            );
        });

        // The classifier reading the conversation again counts the call
        // once, and a booking staff cancelled or deleted stays that way.
        it.each([
            ['CONFIRMED', order({ status: ENUM_ORDER_STATUS.CONFIRMED })],
            ['CANCELLED', order({ status: ENUM_ORDER_STATUS.CANCELLED })],
            ['deleted', order({ deletedAt: new Date('2026-12-02T00:00:00Z') })],
        ])('leaves the %s order of that tool call alone', async (_l, found) => {
            orderRepository.findOne.mockResolvedValue(found);

            await service.recordToolPurchase('c1', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(orderRepository.save).not.toHaveBeenCalled();
        });

        it('confirms a PENDING order of that tool call', async () => {
            const pending = order();
            orderRepository.findOne.mockResolvedValue(pending);

            await service.recordToolPurchase('c1', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(pending.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
        });

        it('records nothing without a summary or a code', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordToolPurchase('c1', {
                ...purchase,
                code: '',
                summary: ' ',
            });

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(customerMarketingService.setStage).not.toHaveBeenCalled();
        });

        // Without the orders feature the shop cannot see orders, so only the
        // stage moves.
        it('only moves the stage while the orders flag is off', async () => {
            featureFlagService.isEnabled.mockResolvedValueOnce(false);

            await service.recordToolPurchase('c1', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(customerMarketingService.setStage).toHaveBeenCalledWith(
                'c1',
                workspaceId,
                'BOUGHT_ONCE',
                {
                    actor: 'CLASSIFIER',
                    reason: 'Đặt bàn 10 người 19:00 02/12',
                    conversationId: 'conv-1',
                }
            );
        });

        it('ignores an unknown customer', async () => {
            customerRepository.findOne.mockResolvedValue(null);

            await service.recordToolPurchase('c9', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(customerMarketingService.setStage).not.toHaveBeenCalled();
        });
    });

    describe('recordChatDraft', () => {
        const draft = {
            items: [
                {
                    name: 'Kem chống nắng SPF50',
                    quantity: 2,
                    unitPrice: 150000,
                },
                { name: 'Túi quà', quantity: 1 },
            ],
            note: 'Giao giờ hành chính',
            conversationId: 'conv-1',
        };

        it('creates a PENDING chat order with groups matched by name', async () => {
            orderRepository.findOne.mockResolvedValue(null);
            const created = await service.recordChatDraft('c1', draft);

            expect(orderRepository.findOne).toHaveBeenCalledWith(
                expect.objectContaining({
                    workspace: workspaceId,
                    conversationId: 'conv-1',
                    status: ENUM_ORDER_STATUS.PENDING,
                    source: ENUM_ORDER_SOURCE.CHAT,
                })
            );
            const data = orderRepository.create.mock.calls[0][0];
            expect(data.status).toBe(ENUM_ORDER_STATUS.PENDING);
            expect(data.source).toBe(ENUM_ORDER_SOURCE.CHAT);
            expect(data.conversationId).toBe('conv-1');
            expect(data.total).toBe(300000);
            expect(data.items.map((i: any) => i.productGroup)).toEqual([
                'g1',
                undefined,
            ]);
            expect(created.status).toBe(ENUM_ORDER_STATUS.PENDING);
        });

        it('replaces the draft already noted in the same conversation', async () => {
            const existing = order({ conversationId: 'conv-1' });
            orderRepository.findOne.mockResolvedValue(existing);

            await service.recordChatDraft('c1', draft);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(orderRepository.replaceItems).toHaveBeenCalledWith(
                existing,
                expect.arrayContaining([
                    expect.objectContaining({ productGroupId: 'g1' }),
                ])
            );
            expect(existing.total).toBe(300000);
        });

        it('creates a new order without a conversation to match', async () => {
            const { conversationId: _, ...noConversation } = draft;
            await service.recordChatDraft('c1', noConversation);
            expect(orderRepository.findOne).not.toHaveBeenCalled();
            expect(orderRepository.create).toHaveBeenCalled();
        });

        it('rejects an unknown customer', async () => {
            customerRepository.findOne.mockResolvedValue(null);
            await expect(
                service.recordChatDraft('c9', draft)
            ).rejects.toBeInstanceOf(NotFoundException);
        });

        // An apps/ai that still offers record_order must not write orders
        // the shop cannot see.
        it('records nothing while the orders flag is off', async () => {
            featureFlagService.isEnabled.mockResolvedValueOnce(false);
            await expect(
                service.recordChatDraft('c1', draft)
            ).rejects.toBeInstanceOf(NotFoundException);
            expect(featureFlagService.isEnabled).toHaveBeenCalledWith(
                'orders',
                workspaceId
            );
            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(orderRepository.replaceItems).not.toHaveBeenCalled();
        });
    });
});
