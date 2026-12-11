import { ProductGroupRepository } from '@app/modules/order/repository/repositories/product-group.repository';
import { OrderService } from '@app/modules/order/services/order.service';
import { ToolInvocationRepository } from '@app/modules/tool/repository/repositories/tool-invocation.repository';
import { ENUM_TOOL_INVOCATION_STATUS } from '@app/modules/tool/enums/tool-invocation-status.enum';
import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
    CUSTOMER_MARKETING_DEFER_DAYS,
    CUSTOMER_MARKETING_HOSTILE_MAX_AGE_DAYS,
} from '../constants/customer-marketing.constant';
import {
    ENUM_CUSTOMER_JOURNEY_STAGE,
    ENUM_MARKETING_EVENT_ACTOR,
    ENUM_MARKETING_EVENT_KIND,
} from '../enums/customer-marketing.enum';
import { ICustomerMarketingChangeContext } from '../interfaces/customer-marketing.interface';
import {
    ICustomerClassifierToolCall,
    ICustomerMarketingSignal,
    ICustomerPurchaseSignal,
    ICustomerChatPurchaseSignal,
    ICustomerMarketingSignalProductGroup,
    ICustomerMarketingSignalTarget,
} from '../interfaces/customer-marketing-signal.interface';
import { CustomerProductReactionRepository } from '../repository/repositories/customer-product-reaction.repository';
import { MarketingEventRepository } from '../repository/repositories/marketing-event.repository';
import { CustomerMarketingService } from './customer-marketing.service';
import { CustomerProductMarketingService } from './customer-product-marketing.service';

const DAY_MS = 86_400_000;

// The classifier reads the newest tool calls, failed ones marked, cut short:
// long enough to see the order or booking details the bot saw.
const TOOL_CALLS_MAX = 30;
const TOOL_CALL_INPUT_MAX_LEN = 1000;
const TOOL_CALL_OUTPUT_MAX_LEN = 4000;

const TOOL_CALL_STATUS: Record<
    ENUM_TOOL_INVOCATION_STATUS,
    ICustomerClassifierToolCall['status']
> = {
    SUCCESS: 'success',
    ERROR: 'error',
    TIMEOUT: 'timeout',
};

// Written in this order: an intent is kept once per message and product
// group, so a price question must land before interest in the same group.
const KIND_ORDER: ICustomerMarketingSignal['kind'][] = [
    'asked_price',
    'interest',
    'later',
    'hostile',
];

/**
 * Applies the classifier's marketing signals (#500) through the label rules
 * of #499: dated intent, "Tạm hoãn <group>", the Khó chịu flag. Each change
 * is a CLASSIFIER event quoting the customer's message. Re-reading a
 * conversation writes nothing twice.
 */
@Injectable()
export class CustomerMarketingSignalService {
    private readonly logger = new Logger(CustomerMarketingSignalService.name);

    constructor(
        private readonly productMarketingService: CustomerProductMarketingService,
        private readonly marketingService: CustomerMarketingService,
        private readonly eventRepository: MarketingEventRepository,
        private readonly productGroupRepository: ProductGroupRepository,
        private readonly reactionRepository: CustomerProductReactionRepository,
        private readonly toolInvocationRepository: ToolInvocationRepository,
        // OrderModule imports this module, so OrderService is looked up lazily.
        private readonly moduleRef: ModuleRef
    ) {}

    /**
     * The newest tool calls in a conversation, oldest first. A failed call
     * goes too, with its error as the output, so the classifier knows a
     * sale the bot tried to place did not go through.
     */
    async listToolCalls(
        conversationId: string
    ): Promise<ICustomerClassifierToolCall[]> {
        const rows = await this.toolInvocationRepository.findByConversation(
            conversationId,
            TOOL_CALLS_MAX
        );
        return rows.reverse().map(row => {
            const status = TOOL_CALL_STATUS[row.status] ?? 'error';
            const output =
                status === 'success'
                    ? this.toolOutputText(row.outputResult)
                    : (row.errorMessage ??
                      this.toolOutputText(row.outputResult));
            return {
                id: row.id,
                createdAt: row.createdAt,
                name: row.actionName ?? '',
                input: JSON.stringify(row.inputArgs ?? {}).slice(
                    0,
                    TOOL_CALL_INPUT_MAX_LEN
                ),
                output: output.slice(0, TOOL_CALL_OUTPUT_MAX_LEN),
                status,
            };
        });
    }

    /**
     * Records each booking or order the classifier read from a tool call as a
     * purchase (Mua 1 lần). Returns how many were recorded; a failed one is
     * skipped.
     */
    async applyPurchases(
        customerId: string,
        conversationId: string,
        toolCalls: ICustomerClassifierToolCall[],
        purchases: ICustomerPurchaseSignal[]
    ): Promise<number> {
        const orderService = this.moduleRef.get(OrderService, {
            strict: false,
        });
        let applied = 0;
        for (const purchase of purchases) {
            const call = toolCalls[purchase.tool_call_index];
            // A failed call placed nothing.
            if (!call || call.status !== 'success') continue;
            try {
                await orderService.recordToolPurchase(customerId, {
                    conversationId,
                    code: purchase.code ?? '',
                    summary: purchase.summary || call.name,
                    orderedAt: call.createdAt,
                });
                applied++;
            } catch (error: unknown) {
                this.logger.warn(
                    `purchase from tool call ${call.id} failed customer=${customerId}: ` +
                        `${(error as Error).message}`
                );
            }
        }
        return applied;
    }

    /**
     * Records the sales the customer closed in chat, each its own order:
     * bought when the classifier is sure, pending for staff when not. A
     * chat can close an order for the customer and one for a friend, or a
     * repeat order later. Returns how many orders were added or confirmed;
     * a failure is logged and the rest still go.
     */
    async applyChatPurchases(
        target: ICustomerMarketingSignalTarget,
        purchases: ICustomerChatPurchaseSignal[] | null | undefined
    ): Promise<number> {
        if (!purchases?.length) return 0;
        const orderService = this.moduleRef.get(OrderService, {
            strict: false,
        });
        let recorded = 0;
        const seen = new Set<string>();
        for (const purchase of purchases) {
            const message = target.messages[purchase.message_index];
            if (!message) continue;
            const orderNo = Math.max(1, Math.trunc(purchase.order_no ?? 1));
            const place = `${purchase.message_index}:${orderNo}`;
            if (seen.has(place)) continue;
            seen.add(place);
            try {
                const order = await orderService.recordChatPurchase(
                    target.customerId,
                    {
                        conversationId: target.conversationId,
                        summary: purchase.summary ?? purchase.quote ?? '',
                        quote: purchase.quote,
                        productGroupId: purchase.product_group_id ?? null,
                        orderedAt: message.dateSent,
                        orderNo,
                        sure: purchase.sure === true,
                    }
                );
                if (order) recorded++;
            } catch (error: unknown) {
                this.logger.warn(
                    `chat purchase from message ${message.id} failed ` +
                        `customer=${target.customerId}: ${(error as Error).message}`
                );
            }
        }
        return recorded;
    }

    // MCP tools return [{ text }]: the text is what the tool said.
    private toolOutputText(output: unknown): string {
        if (typeof output === 'string') return output;
        if (
            Array.isArray(output) &&
            output.every(part => typeof part?.text === 'string')
        ) {
            return output.map(part => part.text).join('\n');
        }
        return JSON.stringify(output ?? null);
    }

    async listProductGroups(
        workspaceId: string
    ): Promise<ICustomerMarketingSignalProductGroup[]> {
        const groups = await this.productGroupRepository.find(
            { workspace: workspaceId },
            { orderBy: { name: 'ASC' } }
        );
        return groups.map(g => ({ id: g.id, name: g.name }));
    }

    /** Returns how many signals were applied; a failed one is skipped. */
    async apply(
        target: ICustomerMarketingSignalTarget,
        signals: ICustomerMarketingSignal[]
    ): Promise<number> {
        const known = signals.filter(s => KIND_ORDER.includes(s.kind));
        known.sort(
            (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind)
        );
        let applied = 0;
        for (const signal of known) {
            const message = target.messages[signal.message_index];
            if (!message) continue;
            try {
                if (await this.applyOne(target, signal, message)) applied++;
            } catch (error: unknown) {
                this.logger.warn(
                    `marketing signal ${signal.kind} failed customer=${target.customerId} ` +
                        `message=${message.id}: ${(error as Error).message}`
                );
            }
        }
        return applied;
    }

    private async applyOne(
        target: ICustomerMarketingSignalTarget,
        signal: ICustomerMarketingSignal,
        message: { id: string; dateSent: Date }
    ): Promise<boolean> {
        const { customerId, workspaceId } = target;
        const context: ICustomerMarketingChangeContext = {
            actor: ENUM_MARKETING_EVENT_ACTOR.CLASSIFIER,
            reason: signal.quote,
            conversationId: target.conversationId,
            messageId: message.id,
        };
        const productGroupId = signal.product_group_id ?? null;

        switch (signal.kind) {
            case 'interest':
            case 'asked_price':
                await this.productMarketingService.recordIntent(
                    customerId,
                    workspaceId,
                    {
                        stage:
                            signal.kind === 'asked_price'
                                ? ENUM_CUSTOMER_JOURNEY_STAGE.ASKED_PRICE
                                : ENUM_CUSTOMER_JOURNEY_STAGE.INTERESTED,
                        productGroupId,
                        occurredAt: message.dateSent,
                    },
                    context
                );
                return true;
            case 'later': {
                if (!productGroupId) return false;
                const days = signal.defer_days ?? CUSTOMER_MARKETING_DEFER_DAYS;
                const until = new Date(
                    message.dateSent.getTime() + days * DAY_MS
                );
                // The backfill reads newest first, so an older "để sau" must
                // not shorten a postpone that is already longer.
                const existing = await this.reactionRepository.findOne({
                    customer: customerId,
                    productGroup: productGroupId,
                });
                if (existing?.until && existing.until >= until) return false;
                await this.productMarketingService.deferProductGroup(
                    customerId,
                    workspaceId,
                    productGroupId,
                    until,
                    context
                );
                return true;
            }
            case 'hostile': {
                // The 90-day backfill reads old history: only a recent
                // insult marks the customer.
                const age = Date.now() - message.dateSent.getTime();
                if (age > CUSTOMER_MARKETING_HOSTILE_MAX_AGE_DAYS * DAY_MS) {
                    return false;
                }
                // Once per message, and never over a person's decision made
                // after the message: an operator who cleared the flag is not
                // overruled by a re-read or by the 90-day backfill.
                const seen = await this.eventRepository.getTotal({
                    customer: customerId,
                    kind: ENUM_MARKETING_EVENT_KIND.HOSTILE,
                    $or: [
                        { messageId: message.id },
                        {
                            actor: {
                                $in: [
                                    ENUM_MARKETING_EVENT_ACTOR.OPERATOR,
                                    ENUM_MARKETING_EVENT_ACTOR.CLIENT,
                                ],
                            },
                            createdAt: { $gt: message.dateSent },
                        },
                    ],
                });
                if (seen > 0) return false;
                await this.marketingService.setHostile(
                    customerId,
                    workspaceId,
                    true,
                    context
                );
                return true;
            }
        }
    }
}
