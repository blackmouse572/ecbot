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
import { plainToInstance } from 'class-transformer';
import { randomInt } from 'node:crypto';
import {
    ORDER_CODE_ALPHABET,
    ORDER_CODE_ATTEMPTS,
    ORDER_CODE_PREFIX,
    ORDER_DEFAULT_CURRENCY,
} from '../constants/order.constant';
import { OrderGetResponseDto } from '../dtos/response/order.get.response.dto';
import { OrderSummaryResponseDto } from '../dtos/response/order.summary.response.dto';
import { ENUM_ORDER_SOURCE, ENUM_ORDER_STATUS } from '../enums/order.enum';
import {
    ENUM_CUSTOMER_JOURNEY_STAGE,
    ENUM_MARKETING_EVENT_ACTOR,
} from '@app/modules/customer/enums/customer-marketing.enum';
import {
    IOrderChatDraft,
    IOrderToolPurchase,
    IOrderCreate,
    IOrderCreateOptions,
    IOrderItemInput,
    IOrderChatPurchase,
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
     * The classifier read a customer message that closes a sale in chat with
     * no tool placing it ("ok chị lấy 2 hộp"). A sure one is recorded as
     * bought; an unsure one stays PENDING for staff to confirm. A chat can
     * close several orders (one for the customer, one for a friend) and a
     * repeat order weeks later, so each order is found again by the time of
     * the message that closed it plus its place in that message: reading it
     * again confirms a pending one on a sure read and leaves a confirmed,
     * cancelled or deleted one alone.
     */
    async recordChatPurchase(
        customerId: string,
        purchase: IOrderChatPurchase
    ): Promise<OrderEntity | null> {
        const name = purchase.summary.trim();
        if (!name) return null;
        const customer = await this.customerRepository.findOne({
            id: customerId,
            deletedAt: null,
        } as any);
        if (!customer) return null;
        const workspaceId = customer.workspace.id;

        // Each order closed in a message gets its own instant: the message's
        // time plus its place in it, in milliseconds. The same order is then
        // found again however the classifier lists the orders, and with no
        // column to keep the place in. Deleted ones count too: a chat order
        // staff deleted stays gone.
        const place = Math.min(Math.max(Math.trunc(purchase.orderNo), 1), 100);
        const orderedAt = new Date(purchase.orderedAt.getTime() + place - 1);
        const existing = await this.orderRepository.findOne({
            workspace: workspaceId,
            conversationId: purchase.conversationId,
            orderedAt,
            source: ENUM_ORDER_SOURCE.CHAT,
        });
        if (existing) {
            return purchase.sure &&
                !existing.deletedAt &&
                existing.status === ENUM_ORDER_STATUS.PENDING
                ? this.markConfirmed(existing)
                : null;
        }

        const groups = await this.productGroupService.findAll(workspaceId, {});
        const group =
            groups.find(g => g.id === purchase.productGroupId) ??
            this.productGroupService.matchItemName(name, groups);
        return this.create(workspaceId, {
            customerId,
            items: [{ name, quantity: 1, productGroupId: group?.id ?? null }],
            orderedAt,
            note: purchase.quote?.trim() || undefined,
            conversationId: purchase.conversationId,
            status: purchase.sure
                ? ENUM_ORDER_STATUS.CONFIRMED
                : ENUM_ORDER_STATUS.PENDING,
            source: ENUM_ORDER_SOURCE.CHAT,
        });
    }

    /**
     * The classifier read a tool call that placed a booking or an order (the
     * shop's own system accepted it), so it counts as a purchase without
     * staff confirming it. One order per tool call, so two bookings in a
     * chat are two orders. Without the orders feature the shop cannot see
     * orders, so only the stage moves.
     */
    async recordToolPurchase(
        customerId: string,
        purchase: IOrderToolPurchase
    ): Promise<void> {
        const name = (purchase.summary || purchase.code).trim();
        if (!name) return;
        const customer = await this.customerRepository.findOne({
            id: customerId,
            deletedAt: null,
        } as any);
        if (!customer) return;
        const workspaceId = customer.workspace.id;
        const enabled = await this.featureFlagService.isEnabled(
            ENUM_FEATURE_FLAG.ORDERS,
            workspaceId
        );
        if (!enabled) {
            await this.customerMarketingService.setStage(
                customerId,
                workspaceId,
                ENUM_CUSTOMER_JOURNEY_STAGE.BOUGHT_ONCE,
                {
                    actor: ENUM_MARKETING_EVENT_ACTOR.CLASSIFIER,
                    reason: name,
                    conversationId: purchase.conversationId,
                }
            );
            return;
        }

        // The order of this tool call, by its conversation and time:
        // reading it again counts it once, and one staff cancelled or
        // deleted stays that way. Another call, in this chat or weeks
        // later, is another order.
        const existing = await this.orderRepository.findOne({
            workspace: workspaceId,
            conversationId: purchase.conversationId,
            orderedAt: purchase.orderedAt,
            source: ENUM_ORDER_SOURCE.CHAT,
        });
        if (existing) {
            if (
                !existing.deletedAt &&
                existing.status === ENUM_ORDER_STATUS.PENDING
            ) {
                await this.markConfirmed(existing);
            }
            return;
        }

        const codeTaken =
            !purchase.code ||
            (await this.orderRepository.exists({
                workspace: workspaceId,
                code: purchase.code,
            }));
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
