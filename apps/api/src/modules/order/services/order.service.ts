import { ENUM_FEATURE_FLAG } from '@app/modules/feature-flag/enums/feature-flag.enum';
import { FeatureFlagService } from '@app/modules/feature-flag/services/feature-flag.service';
import { IDatabaseFindAllOptions } from '@app/common/database/interfaces/database.interface';
import { CustomerRepository } from '@app/modules/customer/repository/repositories/customer.repository';
import { CustomerMarketingService } from '@app/modules/customer/services/customer-marketing.service';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from 'src/common/pagination/enums/pagination.enum';
import { plainToInstance } from 'class-transformer';
import { randomInt } from 'node:crypto';
import {
    ORDER_CODE_ALPHABET,
    ORDER_CODE_ATTEMPTS,
    ORDER_CHAT_SALE_REPEAT_GUARD_DAYS,
    ORDER_CODE_PREFIX,
    ORDER_DEFAULT_CURRENCY,
} from '../constants/order.constant';
import { OrderGetResponseDto } from '../dtos/response/order.get.response.dto';
import { OrderSummaryResponseDto } from '../dtos/response/order.summary.response.dto';
import { ENUM_ORDER_SOURCE, ENUM_ORDER_STATUS } from '../enums/order.enum';
import {
    IOrderChatDraft,
    IOrderChatSale,
    IOrderToolPurchase,
    IOrderCreate,
    IOrderCreateOptions,
    IOrderItemInput,
    IOrderUpdate,
} from '../interfaces/order.interface';
import { OrderEntity } from '../repository/entities/order.entity';
import { OrderRepository } from '../repository/repositories/order.repository';
import { ProductGroupRepository } from '../repository/repositories/product-group.repository';
import { ProductGroupService } from './product-group.service';

@Injectable()
export class OrderService {
    private readonly logger = new Logger(OrderService.name);

    constructor(
        private readonly orderRepository: OrderRepository,
        private readonly productGroupRepository: ProductGroupRepository,
        private readonly customerRepository: CustomerRepository,
        private readonly productGroupService: ProductGroupService,
        private readonly customerMarketingService: CustomerMarketingService,
        private readonly featureFlagService: FeatureFlagService
    ) {}

    findAll(
        workspaceId: string,
        find: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<OrderEntity[]> {
        return this.orderRepository.find(
            { ...find, workspace: workspaceId, deletedAt: null },
            options
        );
    }

    async summaryOfCustomer(
        workspaceId: string,
        customerId: string
    ): Promise<OrderSummaryResponseDto> {
        return plainToInstance(
            OrderSummaryResponseDto,
            await this.orderRepository.summaryOfCustomer(
                workspaceId,
                customerId
            ),
            { excludeExtraneousValues: true }
        );
    }

    getTotal(workspaceId: string, find: Record<string, any>): Promise<number> {
        return this.orderRepository.getTotal({
            ...find,
            workspace: workspaceId,
            deletedAt: null,
        });
    }

    async findOneInWorkspaceOrFail(
        id: string,
        workspaceId: string
    ): Promise<OrderEntity> {
        const order = await this.orderRepository.findOne({
            id,
            workspace: workspaceId,
            deletedAt: null,
        });
        if (!order) {
            throw new NotFoundException({
                message: 'order.error.notFound',
                statusCode: 404,
            });
        }
        return order;
    }

    async create(
        workspaceId: string,
        input: IOrderCreate,
        options: IOrderCreateOptions = {}
    ): Promise<OrderEntity> {
        const customer = await this.customerRepository.findOne({
            id: input.customerId,
            workspace: workspaceId,
            deletedAt: null,
        } as any);
        if (!customer) {
            throw new NotFoundException({
                message: 'customer.error.notFound',
                statusCode: 404,
            });
        }
        await this.assertGroupsInWorkspace(workspaceId, input.items);

        const code = input.code
            ? await this.assertCodeFree(workspaceId, input.code)
            : await this.generateCode(workspaceId);

        const order = await this.orderRepository.create({
            workspace: workspaceId as any,
            customer,
            code,
            total: this.resolveTotal(input.items, input.total),
            currency: input.currency ?? ORDER_DEFAULT_CURRENCY,
            status: ENUM_ORDER_STATUS.PENDING,
            source: input.source,
            orderedAt: input.orderedAt ?? new Date(),
            note: input.note,
            conversationId: input.conversationId,
            items: input.items.map(item => ({
                name: item.name,
                productGroup: (item.productGroupId ?? undefined) as any,
                quantity: item.quantity,
                unitPrice: item.unitPrice ?? undefined,
            })) as any,
        });

        return input.status === ENUM_ORDER_STATUS.CONFIRMED
            ? this.markConfirmed(order, options.refreshCycles ?? true)
            : order;
    }

    /**
     * The classifier read a tool call that placed a booking or an order (the
     * shop's own system accepted it), so it counts as a purchase without
     * staff confirming it. One order per conversation: a draft the bot noted
     * there is confirmed, and a confirmed one is left alone. After staff
     * cancelled one, only a booking with a new code counts, so reading the
     * cancelled booking again never brings it back. It is recorded whatever
     * the orders flag says: marketing needs the purchase date. Returns
     * whether it created an order or confirmed a draft.
     */
    async recordToolPurchase(
        customerId: string,
        purchase: IOrderToolPurchase
    ): Promise<boolean> {
        const name = (purchase.summary || purchase.code).trim();
        if (!name) return false;
        const customer = await this.customerRepository.findOne({
            id: customerId,
            deletedAt: null,
        } as any);
        if (!customer) return false;
        const workspaceId = customer.workspace.id;

        const existing = await this.orderRepository.findOne(
            {
                workspace: workspaceId,
                conversationId: purchase.conversationId,
                deletedAt: null,
            },
            { order: { createdAt: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC } }
        );
        if (existing?.status === ENUM_ORDER_STATUS.CONFIRMED) return false;
        if (existing?.status === ENUM_ORDER_STATUS.PENDING) {
            await this.markConfirmed(existing);
            return true;
        }

        const codeTaken =
            !purchase.code ||
            (await this.orderRepository.exists({
                workspace: workspaceId,
                code: purchase.code,
            }));
        if (existing && codeTaken) return false;
        const groups = await this.productGroupService.findAll(workspaceId, {});
        await this.create(workspaceId, {
            customerId,
            code: codeTaken ? undefined : purchase.code,
            items: [
                {
                    name,
                    quantity: 1,
                    productGroupId:
                        this.productGroupService.matchItemName(name, groups)
                            ?.id ?? null,
                },
            ],
            orderedAt: purchase.orderedAt,
            conversationId: purchase.conversationId,
            status: ENUM_ORDER_STATUS.CONFIRMED,
            source: ENUM_ORDER_SOURCE.CHAT,
        });
        return true;
    }

    /**
     * The classifier read a sale the customer closed in chat, with no tool
     * placing it (most shops take orders by hand). A clear one counts as a
     * purchase, like a tool's; a maybe one is a PENDING draft ("Có thể đã
     * mua") for staff to confirm, added only when the conversation has no
     * order yet. A chat sale soon after a confirmed purchase is skipped: it is
     * most likely that purchase again ("nhận hàng rồi"). Returns whether
     * it wrote an order (created one or confirmed a draft).
     */
    async recordChatSale(
        customerId: string,
        sale: IOrderChatSale
    ): Promise<boolean> {
        const name = sale.summary.trim();
        if (!name) return false;
        const customer = await this.customerRepository.findOne({
            id: customerId,
            deletedAt: null,
        } as any);
        if (!customer) return false;
        const workspaceId = customer.workspace.id;

        const since = new Date(
            sale.orderedAt.getTime() -
                ORDER_CHAT_SALE_REPEAT_GUARD_DAYS * 24 * 60 * 60 * 1000
        );
        const recent = await this.orderRepository.exists({
            customer: customerId,
            status: ENUM_ORDER_STATUS.CONFIRMED,
            orderedAt: { $gte: since },
            conversationId: { $ne: sale.conversationId },
            deletedAt: null,
        } as any);
        if (recent) return false;

        if (sale.sure) {
            return this.recordToolPurchase(customerId, {
                conversationId: sale.conversationId,
                code: '',
                summary: name,
                orderedAt: sale.orderedAt,
            });
        }
        // The draft waits for staff on the order screens, which the flag
        // hides; only a confirmed purchase is needed by marketing.
        const ordersOn = await this.featureFlagService.isEnabled(
            ENUM_FEATURE_FLAG.ORDERS,
            workspaceId
        );
        if (!ordersOn) return false;
        const existing = await this.orderRepository.exists({
            workspace: workspaceId,
            conversationId: sale.conversationId,
            deletedAt: null,
        });
        if (existing) return false;
        const groups = await this.productGroupService.findAll(workspaceId, {});
        await this.create(workspaceId, {
            customerId,
            items: [
                {
                    name,
                    quantity: 1,
                    productGroupId:
                        this.productGroupService.matchItemName(name, groups)
                            ?.id ?? null,
                },
            ],
            orderedAt: sale.orderedAt,
            conversationId: sale.conversationId,
            status: ENUM_ORDER_STATUS.PENDING,
            source: ENUM_ORDER_SOURCE.CHAT,
        });
        return true;
    }

    /**
     * The bot noted an order the customer confirmed in chat. It stays PENDING
     * until staff confirm it, and a later note in the same conversation
     * replaces the draft instead of adding a second order. Items get the
     * product group their name matches.
     */
    async recordChatDraft(
        customerId: string,
        input: IOrderChatDraft
    ): Promise<OrderEntity> {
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
        const enabled = await this.featureFlagService.isEnabled(
            ENUM_FEATURE_FLAG.ORDERS,
            workspaceId
        );
        if (!enabled) {
            throw new NotFoundException({
                message: 'featureFlag.error.off',
                statusCode: 404,
            });
        }
        const groups = await this.productGroupService.findAll(workspaceId, {});
        const items = input.items.map(item => ({
            ...item,
            productGroupId:
                this.productGroupService.matchItemName(item.name, groups)?.id ??
                null,
        }));

        const draft = input.conversationId
            ? await this.orderRepository.findOne({
                  workspace: workspaceId,
                  conversationId: input.conversationId,
                  status: ENUM_ORDER_STATUS.PENDING,
                  source: ENUM_ORDER_SOURCE.CHAT,
                  deletedAt: null,
              })
            : null;
        if (draft) {
            return this.update(draft.id, workspaceId, {
                items,
                total: input.total,
                note: input.note,
            });
        }
        return this.create(workspaceId, {
            customerId,
            items,
            total: input.total,
            note: input.note,
            conversationId: input.conversationId,
            status: ENUM_ORDER_STATUS.PENDING,
            source: ENUM_ORDER_SOURCE.CHAT,
        });
    }

    async update(
        id: string,
        workspaceId: string,
        input: IOrderUpdate
    ): Promise<OrderEntity> {
        const order = await this.findOneInWorkspaceOrFail(id, workspaceId);
        if (order.status === ENUM_ORDER_STATUS.CANCELLED) {
            throw new BadRequestException({
                message: 'order.error.cancelled',
                statusCode: 400,
            });
        }

        if (input.code !== undefined && input.code !== order.code) {
            order.code = await this.assertCodeFree(
                workspaceId,
                input.code,
                order.id
            );
        }
        if (input.orderedAt !== undefined) order.orderedAt = input.orderedAt;
        if (input.note !== undefined) order.note = input.note ?? undefined;

        const groupsBefore = this.groupIds(order);
        if (input.items) {
            await this.assertGroupsInWorkspace(workspaceId, input.items);
            await this.orderRepository.replaceItems(order, input.items);
        }
        // New items recompute the total only when they carry prices, so
        // replacing the items of an order known by its total keeps it.
        if (input.total !== undefined) {
            order.total = input.total;
        } else if (input.items?.some(item => item.unitPrice !== undefined)) {
            order.total = this.resolveTotal(input.items);
        }

        const saved = await this.orderRepository.save(order);
        if (saved.status === ENUM_ORDER_STATUS.CONFIRMED) {
            await this.productGroupService.refreshLearnedCycles([
                ...groupsBefore,
                ...this.groupIds(saved),
            ]);
        }
        return saved;
    }

    /** The only path to CONFIRMED: a confirmed order counts as a purchase. */
    async confirm(id: string, workspaceId: string): Promise<OrderEntity> {
        const order = await this.findOneInWorkspaceOrFail(id, workspaceId);
        if (order.status !== ENUM_ORDER_STATUS.PENDING) {
            throw new BadRequestException({
                message: 'order.error.notPending',
                statusCode: 400,
            });
        }
        return this.markConfirmed(order);
    }

    async cancel(id: string, workspaceId: string): Promise<OrderEntity> {
        const order = await this.findOneInWorkspaceOrFail(id, workspaceId);
        if (order.status === ENUM_ORDER_STATUS.CANCELLED) {
            throw new BadRequestException({
                message: 'order.error.cancelled',
                statusCode: 400,
            });
        }
        const wasConfirmed = order.status === ENUM_ORDER_STATUS.CONFIRMED;
        order.status = ENUM_ORDER_STATUS.CANCELLED;
        const saved = await this.orderRepository.save(order);
        if (wasConfirmed) {
            await this.productGroupService.refreshLearnedCycles(
                this.groupIds(saved)
            );
            await this.onCancelled(saved);
        }
        return saved;
    }

    /**
     * Runs after a confirmed order is cancelled: the customer's last order
     * falls back to the latest one still confirmed. A failure is logged and
     * the cancel still succeeds.
     */
    private async onCancelled(order: OrderEntity): Promise<void> {
        try {
            await this.customerMarketingService.onOrderCancelled(order);
        } catch (error: unknown) {
            this.logger.error(
                `Last order date not updated for order ${order.id}`,
                error instanceof Error ? error.stack : String(error)
            );
        }
    }

    /**
     * Runs after an order becomes CONFIRMED: moves the customer to Mua 1 lần
     * or Mua nhiều lần. The order is already saved, so a failure here is
     * logged and the confirmation still succeeds.
     */
    async onConfirmed(order: OrderEntity): Promise<void> {
        try {
            await this.customerMarketingService.onOrderConfirmed(order);
        } catch (error: unknown) {
            this.logger.error(
                `Journey stage not updated for order ${order.id}`,
                error instanceof Error ? error.stack : String(error)
            );
        }
    }

    mapGet(order: OrderEntity): OrderGetResponseDto {
        return plainToInstance(
            OrderGetResponseDto,
            {
                ...order,
                customerId: order.customer?.id,
                customerName: order.customer?.name ?? null,
                customerPhone: order.customer?.phone ?? null,
                items: order.items.getItems().map(item => ({
                    id: item.id,
                    name: item.name,
                    productGroupId: item.productGroup?.id ?? null,
                    productGroupName: item.productGroup?.name ?? null,
                    quantity: item.quantity,
                    unitPrice: item.unitPrice ?? null,
                })),
            },
            { excludeExtraneousValues: true }
        );
    }

    mapList(orders: OrderEntity[]): OrderGetResponseDto[] {
        return orders.map(order => this.mapGet(order));
    }

    private async markConfirmed(
        order: OrderEntity,
        refreshCycles = true
    ): Promise<OrderEntity> {
        order.status = ENUM_ORDER_STATUS.CONFIRMED;
        order.confirmedAt = new Date();
        const saved = await this.orderRepository.save(order);
        if (refreshCycles) {
            await this.productGroupService.refreshLearnedCycles(
                this.groupIds(saved)
            );
        }
        await this.onConfirmed(saved);
        return saved;
    }

    // A given total wins (an import may only know the total); otherwise the
    // sum of the priced items.
    private resolveTotal(items: IOrderItemInput[], total?: number): number {
        if (total !== undefined) return total;
        return items.reduce(
            (sum, item) => sum + (item.unitPrice ?? 0) * item.quantity,
            0
        );
    }

    groupIds(order: OrderEntity): string[] {
        return order.items
            .getItems()
            .flatMap(item => (item.productGroup ? [item.productGroup.id] : []));
    }

    private async assertGroupsInWorkspace(
        workspaceId: string,
        items: IOrderItemInput[]
    ): Promise<void> {
        const ids = [
            ...new Set(
                items.flatMap(item =>
                    item.productGroupId ? [item.productGroupId] : []
                )
            ),
        ];
        if (!ids.length) return;
        const found = await this.productGroupRepository.find(
            { id: { $in: ids }, workspace: workspaceId },
            { populate: [] }
        );
        if (found.length !== ids.length) {
            throw new BadRequestException({
                message: 'order.productGroup.error.notFound',
                statusCode: 400,
            });
        }
    }

    private async assertCodeFree(
        workspaceId: string,
        code: string,
        excludeId?: string
    ): Promise<string> {
        const taken = await this.orderRepository.exists(
            { workspace: workspaceId, code },
            { excludeId }
        );
        if (taken) {
            throw new ConflictException({
                message: 'order.error.codeExists',
                statusCode: 409,
            });
        }
        return code;
    }

    private async generateCode(workspaceId: string): Promise<string> {
        const date = new Date().toISOString().slice(2, 10).replace(/-/g, '');
        for (let attempt = 0; attempt < ORDER_CODE_ATTEMPTS; attempt++) {
            const suffix = Array.from(
                { length: 4 },
                () => ORDER_CODE_ALPHABET[randomInt(ORDER_CODE_ALPHABET.length)]
            ).join('');
            const code = `${ORDER_CODE_PREFIX}-${date}-${suffix}`;
            const taken = await this.orderRepository.exists({
                workspace: workspaceId,
                code,
            });
            if (!taken) return code;
        }
        throw new ConflictException({
            message: 'order.error.codeExists',
            statusCode: 409,
        });
    }
}
