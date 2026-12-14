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

            expect(orderRepository.findOne).toHaveBeenCalledWith(
                expect.objectContaining({
                    workspace: workspaceId,
                    conversationId: 'conv-1',
                    deletedAt: null,
                }),
                expect.anything()
            );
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

        it('confirms the draft record_order left in the same conversation', async () => {
            const draft = order({ conversationId: 'conv-1' });
            orderRepository.findOne.mockResolvedValue(draft);

            await service.recordToolPurchase('c1', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(draft.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
            expect(
                customerMarketingService.onOrderConfirmed
            ).toHaveBeenCalledWith(draft);
        });

        // A double booking, or the classifier reading the conversation
        // again, counts once.
        it('leaves a conversation that already has a CONFIRMED order alone', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({
                    conversationId: 'conv-1',
                    status: ENUM_ORDER_STATUS.CONFIRMED,
                })
            );

            await service.recordToolPurchase('c1', purchase);

            expect(orderRepository.create).not.toHaveBeenCalled();
            expect(orderRepository.save).not.toHaveBeenCalled();
        });

        // Staff cancelled the first booking: reading it again must not bring
        // it back, but a new booking with its own code counts.
        it('after a cancelled order, creates one only for a new code', async () => {
            orderRepository.findOne.mockResolvedValue(
                order({
                    conversationId: 'conv-1',
                    status: ENUM_ORDER_STATUS.CANCELLED,
                })
            );
            orderRepository.exists.mockResolvedValueOnce(true);

            await service.recordToolPurchase('c1', purchase);
            await service.recordToolPurchase('c1', { ...purchase, code: '' });
            expect(orderRepository.create).not.toHaveBeenCalled();

            await service.recordToolPurchase('c1', {
                ...purchase,
                code: 'MOC-NEW1',
            });
            expect(orderRepository.create.mock.calls[0][0].code).toBe(
                'MOC-NEW1'
            );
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

        // Marketing needs the purchase date (Bán thêm, Mua lại, Đánh thức),
        // so a detected purchase is recorded whatever the orders flag says.
        it('records the purchase without asking the orders flag', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await service.recordToolPurchase('c1', purchase);

            expect(featureFlagService.isEnabled).not.toHaveBeenCalled();
            expect(orderRepository.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    source: ENUM_ORDER_SOURCE.CHAT,
                    conversationId: 'conv-1',
                })
            );
            // create() writes the row PENDING, then confirms it in place.
            expect(orderRepository.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    status: ENUM_ORDER_STATUS.CONFIRMED,
                })
            );
            expect(
                customerMarketingService.onOrderConfirmed
            ).toHaveBeenCalled();
            expect(customerMarketingService.setStage).not.toHaveBeenCalled();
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

    describe('recordChatSale', () => {
        const sale = {
            conversationId: 'conv-1',
            summary: 'Kem chống nắng SPF50',
            sure: true,
            orderedAt: new Date('2026-12-01T10:00:00Z'),
        };

        it('records a clear sale as a confirmed purchase with no code', async () => {
            orderRepository.findOne.mockResolvedValue(null);

            await expect(service.recordChatSale('c1', sale)).resolves.toBe(
                true
            );

            const data = orderRepository.create.mock.calls[0][0];
            expect(data.source).toBe(ENUM_ORDER_SOURCE.CHAT);
            expect(data.conversationId).toBe('conv-1');
            expect(data.orderedAt).toEqual(sale.orderedAt);
            expect(data.items.map((i: any) => i.productGroup)).toEqual(['g1']);
            expect(orderRepository.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    status: ENUM_ORDER_STATUS.CONFIRMED,
                })
            );
            expect(
                customerMarketingService.onOrderConfirmed
            ).toHaveBeenCalled();
        });

        it('notes a maybe sale as a draft for staff to confirm', async () => {
            await expect(
                service.recordChatSale('c1', { ...sale, sure: false })
            ).resolves.toBe(true);

            const data = orderRepository.create.mock.calls[0][0];
            expect(data.status).toBe(ENUM_ORDER_STATUS.PENDING);
            expect(data.conversationId).toBe('conv-1');
            expect(orderRepository.save).not.toHaveBeenCalledWith(
                expect.objectContaining({
                    status: ENUM_ORDER_STATUS.CONFIRMED,
                })
            );
            expect(
                customerMarketingService.onOrderConfirmed
            ).not.toHaveBeenCalled();
        });

        it('adds no draft when the conversation already has an order', async () => {
            // 1st exists: no recent purchase; 2nd: this conversation's order.
            orderRepository.exists
                .mockResolvedValueOnce(false)
                .mockResolvedValueOnce(true);

            await expect(
                service.recordChatSale('c1', { ...sale, sure: false })
            ).resolves.toBe(false);

            expect(orderRepository.create).not.toHaveBeenCalled();
        });

        // The draft lives on the order screens the flag hides.
        it('adds no draft while the orders flag is off', async () => {
            featureFlagService.isEnabled.mockResolvedValueOnce(false);

            await expect(
                service.recordChatSale('c1', { ...sale, sure: false })
            ).resolves.toBe(false);

            expect(featureFlagService.isEnabled).toHaveBeenCalledWith(
                'orders',
                workspaceId
            );
            expect(orderRepository.create).not.toHaveBeenCalled();
        });

        it('still records a clear sale while the orders flag is off', async () => {
            featureFlagService.isEnabled.mockResolvedValue(false);
            orderRepository.findOne.mockResolvedValue(null);

            await expect(service.recordChatSale('c1', sale)).resolves.toBe(
                true
            );
            featureFlagService.isEnabled.mockResolvedValue(true);
        });

        // "Nhận hàng rồi" a few days after a purchase is that purchase again.
        it('skips a sale soon after a confirmed purchase in another conversation', async () => {
            orderRepository.exists.mockResolvedValueOnce(true);

            await expect(service.recordChatSale('c1', sale)).resolves.toBe(
                false
            );

            expect(orderRepository.exists).toHaveBeenCalledWith(
                expect.objectContaining({
                    customer: 'c1',
                    status: ENUM_ORDER_STATUS.CONFIRMED,
                    orderedAt: { $gte: new Date('2026-11-17T10:00:00Z') },
                    conversationId: { $ne: 'conv-1' },
                })
            );
            expect(orderRepository.create).not.toHaveBeenCalled();
        });

        it('records nothing without a summary or for an unknown customer', async () => {
            await service.recordChatSale('c1', { ...sale, summary: ' ' });
            customerRepository.findOne.mockResolvedValue(null);
            await service.recordChatSale('c9', sale);

            expect(orderRepository.create).not.toHaveBeenCalled();
        });
    });
});
