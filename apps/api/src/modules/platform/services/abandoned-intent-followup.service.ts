import { ENUM_CHATBOT_LANGUAGE } from '@app/modules/chatbot/enums/chatbot.enum';
import { ChatbotTimezoneService } from '@app/modules/chatbot/services/chatbot-timezone.service';
import { ENUM_CONVERSATION_STATUS } from '@app/modules/conversation/enums/conversation.enum';
import { ENUM_MESSAGE_DIRECTION } from '@app/modules/conversation/enums/message.enum';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { ConversationRepository } from '@app/modules/conversation/repository/repositories/conversation.repository';
import { ENUM_CUSTOMER_MARKETING_PERMISSION } from '@app/modules/customer/enums/customer-marketing.enum';
import { ICustomerMarketingSignal } from '@app/modules/customer/interfaces/customer-marketing-signal.interface';
import { CustomerMarketingStateEntity } from '@app/modules/customer/repository/entities/customer-marketing-state.entity';
import { CustomerMarketingStateRepository } from '@app/modules/customer/repository/repositories/customer-marketing-state.repository';
import { Injectable, Logger } from '@nestjs/common';
import { DateTime } from 'luxon';
import { ABANDONED_INTENT_REASON_PREFIX } from '../constants/followup.constant';
import {
    IAbandonedIntentInput,
    IAbandonedIntentMessage,
} from '../interfaces/followup.interface';
import { FollowupRepository } from '../repository/repositories/followup.repository';
import { pickNudgeTime } from '../utils/abandoned-intent-time.util';
import { isAgentSilenced } from '../utils/agent-silenced.util';
import { FollowupService } from './followup.service';
import { PlatformAdapterRegistry } from './platform-adapter.registry';

/**
 * After the classifier reads a quiet conversation: a customer who asked the
 * price (or about a product) and did not buy gets one nudge, at a time the
 * bot picks, when the agent has "Nhắc khách hỏi giá chưa mua" on. Never
 * after an order, a booking, a complaint, staff taking over or an opt-out,
 * and once per conversation and product group.
 */
@Injectable()
export class AbandonedIntentFollowupService {
    private readonly logger = new Logger(AbandonedIntentFollowupService.name);

    constructor(
        private readonly conversationRepository: ConversationRepository,
        private readonly stateRepository: CustomerMarketingStateRepository,
        private readonly followupRepository: FollowupRepository,
        private readonly followupService: FollowupService,
        private readonly registry: PlatformAdapterRegistry,
        private readonly timezoneService: ChatbotTimezoneService
    ) {}

    /** The new follow-up's id, or null when the customer gets no nudge. */
    async consider(input: IAbandonedIntentInput): Promise<string | null> {
        const intent = this.latestIntent(input.signals);
        if (!intent) return null;
        if (
            input.customerUpset ||
            input.purchases > 0 ||
            input.signals.some(s => s.kind === 'hostile')
        ) {
            return this.skip(input, 'customer bought or is unhappy');
        }

        const conversation = await this.conversationRepository.findOneById(
            input.conversationId,
            {
                populate: [
                    'account',
                    'contactPoint',
                    'chatbot',
                    'chatbot.workspace',
                ] as any,
            } as any
        );
        if (!conversation || !this.botMayWrite(conversation)) {
            return this.skip(input, 'agent switch off or bot not replying');
        }

        const asked = input.messages[intent.message_index];
        const lastInbound = input.messages
            .filter(m => m.direction === ENUM_MESSAGE_DIRECTION.INBOUND)
            .at(-1);
        const state = await this.stateRepository.findByCustomer(
            input.customerId
        );
        if (!asked || !this.customerMayGetIt(state, asked.dateSent)) {
            return this.skip(input, 'customer opted out or ordered');
        }

        const reason = `${ABANDONED_INTENT_REASON_PREFIX}:${intent.product_group_id ?? 'shop'}`;
        const earlier = await this.followupRepository.find({
            conversation: input.conversationId,
            reason,
            deletedAt: null,
        });
        if (earlier.length) return this.skip(input, 'already nudged');

        const at =
            lastInbound && this.pickTime(conversation, input, lastInbound);
        if (!at) return this.skip(input, 'no time fits the window');

        try {
            return await this.followupService.schedule(
                {
                    conversationId: conversation.id,
                    chatbotId: conversation.chatbot.id,
                    userId: conversation.senderId,
                    providerId: conversation.account.id,
                    customerId: input.customerId,
                    contactPointId: conversation.contactPoint!.id,
                    prompt: this.prompt(
                        intent,
                        conversation.chatbot.primaryLanguage
                    ),
                    reason,
                    // The newest customer message the nudge was planned from:
                    // any other one when it fires means they wrote again.
                    triggerMessageId: lastInbound!.id,
                },
                {
                    delayMinutes: Math.ceil(
                        (at.getTime() - Date.now()) / 60_000
                    ),
                }
            );
        } catch (error: unknown) {
            this.logger.warn(
                `abandoned intent not scheduled conv=${input.conversationId}: ${(error as Error).message}`
            );
            return null;
        }
    }

    /** The newest price question or interest; a price question wins a tie. */
    private latestIntent(
        signals: ICustomerMarketingSignal[]
    ): ICustomerMarketingSignal | null {
        const rank = (s: ICustomerMarketingSignal) =>
            s.message_index * 2 + (s.kind === 'asked_price' ? 1 : 0);
        return (
            signals
                .filter(s => s.kind === 'asked_price' || s.kind === 'interest')
                .sort((a, b) => rank(b) - rank(a))[0] ?? null
        );
    }

    private botMayWrite(conversation: ConversationEntity): boolean {
        const chatbot = conversation.chatbot;
        return (
            chatbot.abandonedIntentFollowup &&
            conversation.botEnabled &&
            conversation.status !== ENUM_CONVERSATION_STATUS.RESOLVED &&
            !isAgentSilenced(chatbot, chatbot.workspace) &&
            !conversation.account.repliesPaused &&
            // An anonymous (API-channel) visitor has no customer to nudge.
            !!conversation.contactPoint
        );
    }

    private customerMayGetIt(
        state: CustomerMarketingStateEntity | null,
        askedAt: Date
    ): boolean {
        if (!state) return true;
        if (state.hostile) return false;
        if (state.permission === ENUM_CUSTOMER_MARKETING_PERMISSION.STOPPED) {
            return false;
        }
        if (
            state.permission === ENUM_CUSTOMER_MARKETING_PERMISSION.PAUSED &&
            (!state.permissionUntil || state.permissionUntil > new Date())
        ) {
            return false;
        }
        return !(state.lastOrderAt && state.lastOrderAt >= askedAt);
    }

    private pickTime(
        conversation: ConversationEntity,
        input: IAbandonedIntentInput,
        lastInbound: IAbandonedIntentMessage
    ): Date | null {
        const inbound = input.messages.filter(
            m => m.direction === ENUM_MESSAGE_DIRECTION.INBOUND
        );

        let windowHours: number | null | undefined;
        try {
            windowHours = this.registry.get(conversation.account.type)
                .capabilities.freeMessageWindowHours;
        } catch {
            return null;
        }
        // Left out: the channel has no free route for a message we start.
        if (windowHours === undefined) return null;

        const zones = this.timezoneService.resolve(
            conversation.chatbot,
            conversation
        );
        return pickNudgeTime({
            now: new Date(),
            lastInboundAt: lastInbound.dateSent,
            zone: zones.customer,
            agentZone: zones.agent,
            windowHours,
            preferredHour: input.followupHour,
            usualHour: this.usualHour(inbound, zones.customer),
            openingHours: conversation.chatbot.agentProfile?.openingHours,
        });
    }

    /** The hour the customer writes most, before the newest message. */
    private usualHour(
        inbound: IAbandonedIntentMessage[],
        zone: string
    ): number | null {
        const counts = new Map<number, number>();
        for (const m of inbound.slice(0, -1)) {
            const hour = DateTime.fromJSDate(m.dateSent, { zone }).hour;
            counts.set(hour, (counts.get(hour) ?? 0) + 1);
        }
        let best: number | null = null;
        for (const [hour, count] of counts) {
            if (count >= 2 && (best === null || count > counts.get(best)!)) {
                best = hour;
            }
        }
        return best;
    }

    // Shown to staff as the follow-up's label, and read by the agent when
    // it fires.
    private prompt(intent: ICustomerMarketingSignal, language: string): string {
        if (language !== ENUM_CHATBOT_LANGUAGE.VI) {
            const topic = intent.product_group
                ? `"${intent.product_group}"`
                : "the shop's products";
            const quote = intent.quote ? ` (they said: "${intent.quote}")` : '';
            return (
                `Automatic: the customer asked ${intent.kind === 'asked_price' ? 'the price of' : 'about'} ${topic} and did not buy${quote}. ` +
                'Send one short check-in about that product and ask if they need anything else. Do not push, and do not offer discounts of your own.'
            );
        }
        const topic = intent.product_group
            ? `"${intent.product_group}"`
            : 'sản phẩm của shop';
        const quote = intent.quote ? ` (khách nói: "${intent.quote}")` : '';
        return (
            `Tự động: khách hỏi ${intent.kind === 'asked_price' ? 'giá' : 'về'} ${topic} rồi chưa mua${quote}. ` +
            'Nhắn hỏi thăm một tin ngắn, nhắc đúng sản phẩm đó, hỏi khách còn cần gì không. Không ép mua, không tự đưa ra khuyến mãi.'
        );
    }

    private skip(input: IAbandonedIntentInput, why: string): null {
        this.logger.debug(
            `abandoned intent skipped conv=${input.conversationId}: ${why}`
        );
        return null;
    }
}
