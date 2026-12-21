import { CustomerRepository } from '@app/modules/customer/repository/repositories/customer.repository';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ENUM_ORDER_SOURCE, ENUM_ORDER_STATUS } from '../enums/order.enum';
import { IOrderBotSave } from '../interfaces/order.interface';
import { OrderEntity } from '../repository/entities/order.entity';
import { OrderRepository } from '../repository/repositories/order.repository';
import { OrderNoticeService } from './order-notice.service';
import { OrderSettingsService } from './order-settings.service';
import { OrderService } from './order.service';
import { ProductGroupService } from './product-group.service';

/**
 * Orders the bot saves from chat (save_order) for shops that manage orders in
 * Ecbot. The total is the sum of the bot's unit prices, never a number the
 * bot adds up. An agent that closes orders itself confirms the order, unless
 * a price is missing or the bot was unsure: then it waits in Chờ chốt marked
 * "Cần kiểm tra".
 */
@Injectable()
export class OrderBotService {
    constructor(
        private readonly orderService: OrderService,
        private readonly orderRepository: OrderRepository,
        private readonly customerRepository: CustomerRepository,
        private readonly productGroupService: ProductGroupService,
        private readonly orderSettingsService: OrderSettingsService,
        private readonly orderNoticeService: OrderNoticeService
    ) {}

    async save(customerId: string, input: IOrderBotSave): Promise<OrderEntity> {
        const customer = await this.customerRepository.findOne({
            id: customerId,
            deletedAt: null,
        } as any);
        if (!customer) {
            throw new NotFoundException({
                message: 'customer.error.notFound',
                statusCode: 404,
            });
        }
        const workspaceId = customer.workspace.id;
        if (!(await this.orderSettingsService.isEnabled(workspaceId))) {
            throw new NotFoundException({
                message: 'order.error.disabled',
                statusCode: 404,
            });
        }

        const groups = await this.productGroupService.findAll(workspaceId, {});
        const items = input.items.map(item => ({
            name: item.name,
            quantity: item.quantity,
            unitPrice: item.unitPrice ?? null,
            productGroupId:
                this.productGroupService.matchItemName(item.name, groups)?.id ??
                null,
        }));
        const needsReview =
            !!input.unsure || items.some(item => item.unitPrice === null);
        const confirm = input.close && !needsReview;

        const earlier = await this.findEarlier(workspaceId, input);
        if (earlier) {
            const updated = await this.orderService.update(
                earlier.id,
                workspaceId,
                {
                    items,
                    total: this.sum(items),
                    phone: input.phone ?? earlier.phone ?? null,
                    address: input.address ?? earlier.address ?? null,
                    note: input.note ?? earlier.note ?? null,
                }
            );
            updated.needsReview = needsReview;
            const saved = await this.orderRepository.save(updated);
            return confirm && saved.status === ENUM_ORDER_STATUS.PENDING
                ? this.orderService.confirm(saved.id, workspaceId)
                : saved;
        }

        const created = await this.orderService.create(workspaceId, {
            customerId,
            items,
            total: this.sum(items),
            status: confirm
                ? ENUM_ORDER_STATUS.CONFIRMED
                : ENUM_ORDER_STATUS.PENDING,
            source: ENUM_ORDER_SOURCE.CHAT,
            conversationId: input.conversationId,
            phone: input.phone,
            address: input.address,
            note: input.note,
        });
        if (needsReview) {
            created.needsReview = true;
            await this.orderRepository.save(created);
        }
        await this.orderNoticeService.botSaved(
            workspaceId,
            created,
            input.language
        );
        return created;
    }

    /**
     * The order the bot saved earlier in this chat under that code, when it
     * is changing it. A cancelled one, or one from another chat, is never
     * replaced: the change becomes a new order.
     */
    private async findEarlier(
        workspaceId: string,
        input: IOrderBotSave
    ): Promise<OrderEntity | null> {
        if (!input.replaceCode || !input.conversationId) return null;
        return this.orderRepository.findOne({
            workspace: workspaceId,
            code: input.replaceCode,
            conversationId: input.conversationId,
            source: ENUM_ORDER_SOURCE.CHAT,
            status: { $ne: ENUM_ORDER_STATUS.CANCELLED },
            deletedAt: null,
        });
    }

    private sum(items: { quantity: number; unitPrice: number | null }[]) {
        return items.reduce(
            (total, item) => total + (item.unitPrice ?? 0) * item.quantity,
            0
        );
    }
}
