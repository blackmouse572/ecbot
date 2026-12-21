import { NotFoundException } from '@nestjs/common';
import {
    ENUM_ORDER_SOURCE,
    ENUM_ORDER_STATUS,
} from 'src/modules/order/enums/order.enum';
import { OrderBotService } from 'src/modules/order/services/order-bot.service';
import { ProductGroupService } from 'src/modules/order/services/product-group.service';

describe('OrderBotService', () => {
    const workspaceId = 'w1';
    const conversationId = '0b9a7f4e-1111-4a3b-9c2d-1234567890ab';
    const customer = { id: 'c1', name: 'Lan', workspace: { id: workspaceId } };

    const orderService = {
        create: jest.fn(),
        update: jest.fn(),
        confirm: jest.fn(),
    };
    const orderRepository = { findOne: jest.fn(), save: jest.fn() };
    const customerRepository = { findOne: jest.fn() };
    const productGroupService = {
        findAll: jest.fn(),
        matchItemName: ProductGroupService.prototype.matchItemName,
    };
    const orderSettingsService = { isEnabled: jest.fn() };
    const orderNoticeService = { botSaved: jest.fn() };

    const service = new OrderBotService(
        orderService as any,
        orderRepository as any,
        customerRepository as any,
        productGroupService as any,
        orderSettingsService as any,
        orderNoticeService as any
    );

    const priced = [
        { name: 'Kem chống nắng', quantity: 2, unitPrice: 150000 },
        { name: 'Túi quà', quantity: 1, unitPrice: 20000 },
    ];

    beforeEach(() => {
        jest.clearAllMocks();
        customerRepository.findOne.mockResolvedValue(customer);
        orderSettingsService.isEnabled.mockResolvedValue(true);
        productGroupService.findAll.mockResolvedValue([
            { id: 'g1', name: 'Kem chống nắng' },
        ]);
        orderRepository.findOne.mockResolvedValue(null);
        orderRepository.save.mockImplementation(async e => e);
        orderService.create.mockImplementation(async (_w, data) => ({
            id: 'o1',
            code: 'DH-0001',
            needsReview: false,
            ...data,
        }));
    });

    it('saves a handed-over order as waiting, with the server total, and tells the team', async () => {
        const order = await service.save('c1', {
            items: priced,
            phone: '0901234567',
            address: '12 Lê Lợi',
            conversationId,
            close: false,
            language: 'vi',
        });

        const data = orderService.create.mock.calls[0][1];
        expect(data.status).toBe(ENUM_ORDER_STATUS.PENDING);
        expect(data.source).toBe(ENUM_ORDER_SOURCE.CHAT);
        expect(data.total).toBe(320000);
        expect(data.items[0].productGroupId).toBe('g1');
        expect(data.items[1].productGroupId).toBeNull();
        expect(data.phone).toBe('0901234567');
        expect(order.needsReview).toBe(false);
        expect(orderNoticeService.botSaved).toHaveBeenCalledWith(
            workspaceId,
            order,
            'vi'
        );
    });

    it('confirms a priced, sure order when the agent closes orders itself', async () => {
        await service.save('c1', { items: priced, close: true });
        expect(orderService.create.mock.calls[0][1].status).toBe(
            ENUM_ORDER_STATUS.CONFIRMED
        );
    });

    it('keeps an order with a missing price waiting and marked for a check', async () => {
        const order = await service.save('c1', {
            items: [{ name: 'Gội đầu dưỡng sinh', quantity: 1 }],
            close: true,
        });
        expect(orderService.create.mock.calls[0][1].status).toBe(
            ENUM_ORDER_STATUS.PENDING
        );
        expect(order.needsReview).toBe(true);
        expect(orderRepository.save).toHaveBeenCalledWith(order);
    });

    it('keeps an order the bot was unsure of waiting and marked for a check', async () => {
        const order = await service.save('c1', {
            items: priced,
            close: true,
            unsure: true,
        });
        expect(orderService.create.mock.calls[0][1].status).toBe(
            ENUM_ORDER_STATUS.PENDING
        );
        expect(order.needsReview).toBe(true);
    });

    it('replaces the order it saved earlier in this chat instead of adding one', async () => {
        const earlier = {
            id: 'o1',
            code: 'DH-0001',
            status: ENUM_ORDER_STATUS.PENDING,
            phone: '0901234567',
            address: null,
            note: null,
        };
        orderRepository.findOne.mockResolvedValue(earlier);
        orderService.update.mockResolvedValue({ ...earlier });
        orderService.confirm.mockResolvedValue({
            ...earlier,
            status: ENUM_ORDER_STATUS.CONFIRMED,
        });

        const order = await service.save('c1', {
            items: priced,
            close: true,
            conversationId,
            replaceCode: 'DH-0001',
        });

        expect(orderRepository.findOne.mock.calls[0][0]).toMatchObject({
            code: 'DH-0001',
            conversationId,
            status: { $ne: ENUM_ORDER_STATUS.CANCELLED },
        });
        expect(orderService.create).not.toHaveBeenCalled();
        const changes = orderService.update.mock.calls[0][2];
        expect(changes.total).toBe(320000);
        expect(changes.phone).toBe('0901234567');
        expect(orderService.confirm).toHaveBeenCalledWith('o1', workspaceId);
        expect(order.status).toBe(ENUM_ORDER_STATUS.CONFIRMED);
        expect(orderNoticeService.botSaved).not.toHaveBeenCalled();
    });

    it('adds a new order when the code to replace is from another chat', async () => {
        await service.save('c1', {
            items: priced,
            close: false,
            conversationId,
            replaceCode: 'DH-0009',
        });
        expect(orderService.update).not.toHaveBeenCalled();
        expect(orderService.create).toHaveBeenCalled();
    });

    it('refuses when the workspace has orders turned off', async () => {
        orderSettingsService.isEnabled.mockResolvedValue(false);
        await expect(
            service.save('c1', { items: priced, close: false })
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(orderService.create).not.toHaveBeenCalled();
    });

    it('refuses an unknown customer', async () => {
        customerRepository.findOne.mockResolvedValue(null);
        await expect(
            service.save('c1', { items: priced, close: false })
        ).rejects.toBeInstanceOf(NotFoundException);
    });
});
