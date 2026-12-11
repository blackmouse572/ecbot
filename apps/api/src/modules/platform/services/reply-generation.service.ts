import { CustomerMarketingService } from '@app/modules/customer/services/customer-marketing.service';
import * as Sentry from '@sentry/nestjs';
import { AccountService } from '@app/modules/account/services/account.service';
import { TokenUsageDelta } from '@app/modules/chatbot/interfaces/token-usage-wire.interface';
import { ChatbotAIService } from '@app/modules/chatbot/services/chatbot-ai.service';
import { ENUM_CONVERSATION_ACTIVITY_KIND } from '@app/modules/conversation/enums/conversation-activity.enum';
import { ENUM_CONVERSATION_STATUS } from '@app/modules/conversation/enums/conversation.enum';
import { ENUM_MESSAGE_AUTHOR } from '@app/modules/conversation/enums/message.enum';
import { MessageRepository } from '@app/modules/conversation/repository/repositories/message.repository';
import { ConversationService } from '@app/modules/conversation/services/conversation.service';
import { ConversationMessagingService } from '@app/modules/conversation/services/conversation-messaging.service';
import { ManifestBuilderService } from '@app/modules/tool/services/manifest-builder.service';
import { MikroORM, RequestContext } from '@mikro-orm/core';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { randomUUID } from 'crypto';
import { MESSAGE_TYPING_REFRESH_MS } from '../constants/message-debounce.constant';
import { PROMISED_STAFF_HANDOFF_REASON } from '../constants/handoff.constant';
import { handoffReplyText } from '../utils/handoff-reply.util';
import { fallbackReplyText } from '../utils/fallback-reply.util';
import { text as toText } from '../interfaces/message-model';
import { IMessageAttachment } from '@app/modules/conversation/interfaces/message-media.interface';
import { TurnContextService } from './turn-context.service';
import { GenerationLeaseService } from './generation-lease.service';
import { PlatformAdapterRegistry } from './platform-adapter.registry';
import { replyChannel } from '../utils/reply-channel.util';
import { describeSendError } from '../utils/send-failure.util';
import {
    DeliveryResult,
    StreamingDelivery,
} from './streaming-delivery.service';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from '@app/app/ai-usage-meter.interface';
import { ReplyOutcome } from '../interfaces/reply-outcome.interface';

export interface ReplyInput {
    conversationId: string;
    senderId: string;
    /** Null for an anonymous channel sender: no Customer yet (see
     *  ANONYMOUS_CHANNELS). apps/ai takes `customer_id: None`. */
    customerId?: string | null;
    contactPointId?: string | null;
    texts: string[];
    /** The saved rows of `texts`, in order (see ITurnBurst). */
    messageIds?: string[];
}

const skipped = (reason: string): ReplyOutcome => ({
    status: 'skipped',
    reason,
});
const failed = (reason: string): ReplyOutcome => ({ status: 'failed', reason });
/** Delivered when the last send reached the customer, else not delivered. */
const delivered = (sent: boolean): ReplyOutcome =>
    sent ? { status: 'delivered' } : failed('not_delivered');
/**
 * After the fallback line was due: with no line configured, the silence is
 * the owner's choice (skipped), not a failure the edge should log.
 */
const fallbackOutcome = (
    chatbot: { fallbackMessage?: string | null },
    sent: boolean
): ReplyOutcome =>
    chatbot.fallbackMessage
        ? delivered(sent)
        : skipped('no_fallback_configured');

@Injectable()
export class ReplyGenerationService {
    private readonly logger = new Logger(ReplyGenerationService.name);

    constructor(
        private readonly accountService: AccountService,
        private readonly chatbotAIService: ChatbotAIService,
        private readonly messageRepository: MessageRepository,
        private readonly registry: PlatformAdapterRegistry,
        private readonly lease: GenerationLeaseService,
        private readonly streaming: StreamingDelivery,
        private readonly moduleRef: ModuleRef,
        private readonly orm: MikroORM,
        private readonly manifestBuilder: ManifestBuilderService,
        private readonly turnContext: TurnContextService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter
    ) {}

    private get conversationService(): ConversationService {
        return this.moduleRef.get(ConversationService, { strict: false });
    }

    private get messaging(): ConversationMessagingService {
        return this.moduleRef.get(ConversationMessagingService, {
            strict: false,
        });
    }

    /**
     * A debounce timer or an HTTP caller that fans this work out runs outside
     * the request's ORM context. Fork a fresh EntityManager and run the
     * generation inside its RequestContext so every ORM read/write in `execute`
     * uses a disposable identity map, discarded when the turn settles.
     */
    async run(input: ReplyInput): Promise<ReplyOutcome> {
        if (input.texts.length === 0) return skipped('no_texts');
        const steered: string[] = [];
        const outcome = await RequestContext.create(this.orm.em, () =>
            this.execute(input, steered)
        );
        return steered.length
            ? { ...outcome, steeredMessageIds: steered }
            : outcome;
    }

    /** `steered` collects the newer messages apps/ai took into this turn. */
    private async execute(
        input: ReplyInput,
        steered: string[]
    ): Promise<ReplyOutcome> {
        const { conversationId, senderId, customerId, contactPointId, texts } =
            input;

        // Capture the generation lease. A newer inbound message bumps the epoch
        // (when the message is saved, in MessageProcessorService), so if it moves while we generate, this turn is
        // superseded and must discard rather than send stale context.
        const myEpoch = await this.lease.current(conversationId);

        const conversation =
            await this.conversationService.findOneById(conversationId);
        if (!conversation) return skipped('no_conversation');
        if (!conversation.botEnabled) return skipped('bot_disabled');
        if (conversation.status === ENUM_CONVERSATION_STATUS.RESOLVED)
            return skipped('conversation_resolved');

        const account = await this.accountService.findOne(
            { id: (conversation.account as any).id ?? conversation.account },
            { populate: ['chatbot', 'chatbot.workspace'] } as any
        );
        if (!account?.chatbot) return skipped('no_chatbot');
        if (account.repliesPaused) return skipped('replies_paused');

        const chatbot = account.chatbot;
        const adapter = this.registry.get(account.type);

        // Keep the typing indicator alive: platforms expire it (Messenger after
        // ~20s, Telegram after 5s), but a reply with tool roundtrips can run
        // longer, so re-send it on an interval until stopTyping() fires (final
        // message sent, discard, or no reply).
        let typingTimer: ReturnType<typeof setInterval> | undefined;
        const sendTyping = (on: boolean) => {
            if (chatbot.typingIndicator) {
                adapter.startTyping(account, senderId, on).catch(() => {});
            }
        };
        const startTyping = () => {
            if (!chatbot.typingIndicator || typingTimer) return;
            sendTyping(true);
            typingTimer = setInterval(
                () => sendTyping(true),
                // Floored: a 0 would re-send typing every millisecond.
                Math.max(
                    1000,
                    adapter.capabilities.typingRefreshMs ??
                        MESSAGE_TYPING_REFRESH_MS
                )
            );
            typingTimer.unref?.();
        };
        const stopTyping = () => {
            if (typingTimer) {
                clearInterval(typingTimer);
                typingTimer = undefined;
            }
            sendTyping(false);
        };

        startTyping();
        try {
            // Out of tokens: say the fallback line rather than burning an LLM
            // call we cannot bill. Checked before the Turn context, which
            // describes the burst's images with a model call of its own.
            // No meter is the public build: allowed, and nothing recorded below.
            const budget = (await this.meter?.check(
                chatbot.workspace.id,
                chatbot
            )) ?? { allowed: true };
            if (!budget.allowed) {
                this.logger.log(
                    `Token budget blocked conversation ${conversationId}: ${budget.reason}`
                );
                // A newer message's turn says the same line: send it once.
                if (!(await this.lease.isCurrent(conversationId, myEpoch)))
                    return skipped('superseded');
                return delivered(
                    await this.sendBotText(
                        chatbot,
                        account,
                        senderId,
                        conversationId,
                        fallbackReplyText(chatbot)
                    )
                );
            }

            const tools = await this.manifestBuilder.build(
                chatbot.id,
                chatbot.workspace.id
            );

            // The agent is stateless: history, the burst's message and its
            // images come from the DB each Turn.
            const {
                summary,
                history,
                message,
                usage: describeUsage,
                usageModel: describeModel,
            } = await this.turnContext.build(
                conversationId,
                { texts, messageIds: input.messageIds },
                chatbot.id
            );

            const triggerMessage =
                await this.messageRepository.findLatestInbound(conversationId);

            const ac = new AbortController();
            let deliveryResult: DeliveryResult | null = null;
            // The reply's tool results are kept on its first message.
            let firstReplyId: string | undefined;
            // What the customer got, for the promise check.
            const sentTexts: string[] = [];
            // Photos and files sent with it: send_image leaves no tool note.
            let sentMedia = 0;
            // The channel refused a written reply (shown as "Failed to send").
            let sendRefused = false;
            try {
                const stream = await this.chatbotAIService.streamChat(
                    {
                        chatbot_id: chatbot.id,
                        workspace_id: chatbot.workspace.id,
                        user_id: senderId,
                        provider_id: account.id,
                        message,
                        chat_session_id: conversationId,
                        tools,
                        max_tool_iterations: 5,
                        conversation_id: conversationId,
                        customer_id: customerId,
                        contact_point_id: contactPointId,
                        summary,
                        history,
                        trigger_message_id: triggerMessage?.id,
                        steer_after_message_id: input.messageIds?.at(-1),
                        channel: replyChannel(
                            account.type,
                            adapter.capabilities.reply
                        ),
                        zones: { chatbot, conversation },
                    },
                    ac.signal
                );
                this.logger.debug(
                    `AI stream started for conversation ${conversationId}`
                );
                deliveryResult = await this.streaming.deliver({
                    adapter,
                    account,
                    senderId,
                    conversationId,
                    chatbot, // selects incremental vs buffered by guardrail config
                    stream,
                    abort: ac,
                    isCurrent: () =>
                        this.lease.isCurrent(conversationId, myEpoch),
                    onSegmentPersist: async (
                        segmentText: string,
                        attachments?: IMessageAttachment[]
                    ) => {
                        const clientNonce = randomUUID();
                        const persisted =
                            await this.messageRepository.insertPendingOutbound(
                                conversationId,
                                clientNonce,
                                {
                                    authorType: ENUM_MESSAGE_AUTHOR.BOT,
                                    authorId: chatbot.id,
                                    text: segmentText,
                                    attachments,
                                    dateSent: new Date(),
                                }
                            );
                        firstReplyId ??= persisted.id;
                        if (segmentText.trim()) sentTexts.push(segmentText);
                        sentMedia += attachments?.length ?? 0;
                        return clientNonce;
                    },
                    onSent: async (nonce: string, externalId: string) => {
                        await this.messageRepository.markOutboundSent(
                            nonce,
                            externalId
                        );
                        this.logger.debug(
                            `Outbound sent: conversation=${conversationId} externalId=${externalId}`
                        );
                    },
                    onFailed: async (nonce: string, error: unknown) => {
                        sendRefused = true;
                        this.logger.error(
                            `Send failed for conversation ${conversationId}: ${describeSendError(error)}`
                        );
                        await this.messageRepository.markOutboundFailed(nonce);
                    },
                });
                this.logger.debug(
                    `AI stream completed for conversation ${conversationId}`
                );
            } catch (err) {
                this.logger.error(
                    `AI stream failed for conversation ${conversationId}: ${(err as Error).message}`
                );
                // The AI service failing is ours, not the shop's channel:
                // the platform team hears it through Sentry, not the bell.
                if (!ac.signal.aborted) {
                    Sentry.captureException(err, {
                        tags: {
                            reply_failure: 'ai_stream',
                            workspace_id: chatbot.workspace.id,
                            conversation_id: conversationId,
                        },
                    });
                }
            }

            // Booked before any early return below: the tokens were spent the
            // moment apps/ai generated, whatever we decide to do with the text.
            // Describing the burst's images is billed even when the reply
            // itself was blocked or failed, at the vision model's rate.
            const record = (usage: TokenUsageDelta, model?: string) =>
                this.meter?.record({
                    workspaceId: chatbot.workspace.id,
                    usage,
                    source: ENUM_AI_USAGE_SOURCE.PLATFORM_REPLY,
                    chatbotId: chatbot.id,
                    accountId: account.id,
                    platform: account.type,
                    model: model ?? chatbot.modelTextName,
                    conversationId,
                });

            if (describeUsage) await record(describeUsage, describeModel);

            if (deliveryResult?.usage) await record(deliveryResult.usage);

            if (!deliveryResult) return failed('stream_failed');
            // Steered messages count as answered only when this turn really
            // answered: a superseded, blocked or silent-by-failure turn leaves
            // them to the follow-up turn.
            if (deliveryResult.anySent || deliveryResult.endedWithoutReply)
                steered.push(...(deliveryResult.steeredMessageIds ?? []));

            // What the agent did, for the operator's trace (#286). Only for a
            // reply that reached the customer, so it splices under that reply.
            if (deliveryResult.anySent && deliveryResult.activities?.length) {
                await this.messaging
                    .recordActivities(conversationId, deliveryResult.activities)
                    .catch(err =>
                        this.logger.warn(
                            `recordActivities failed for ${conversationId}: ${(err as Error).message}`
                        )
                    );
            }

            if (
                deliveryResult.anySent &&
                firstReplyId &&
                deliveryResult.toolNotes.length
            ) {
                await this.messageRepository
                    .setToolNotes(firstReplyId, deliveryResult.toolNotes)
                    .catch(err =>
                        this.logger.warn(
                            `setToolNotes failed for ${conversationId}: ${(err as Error).message}`
                        )
                    );
            }

            if (deliveryResult.superseded && !deliveryResult.anySent) {
                this.logger.debug(
                    `Generation superseded for conversation ${conversationId} — discarding`
                );
                return skipped('superseded');
            }

            if (deliveryResult.guardrailBlocked) {
                this.logger.log(
                    `Guardrail block in conversation ${conversationId}: ${deliveryResult.guardrailReason}`
                );
                const current = await this.lease.isCurrent(
                    conversationId,
                    myEpoch
                );
                const sent = await this.handleGuardrailBlock(
                    deliveryResult.guardrailReason,
                    chatbot,
                    account,
                    senderId,
                    conversation,
                    current
                );
                // Not escalated, the owner's line may promise staff.
                if (sent && !chatbot.guardrailEscalateOnBlock) {
                    stopTyping();
                    await this.checkPromises({
                        chatbot,
                        account,
                        senderId,
                        conversationId,
                        myEpoch,
                        customerMessage: texts.join('\n'),
                        reply: chatbot.fallbackMessage ?? '',
                        toolNotes: [],
                        record,
                    });
                }
                return current
                    ? fallbackOutcome(chatbot, sent)
                    : skipped('superseded');
            }

            let anySent = deliveryResult.anySent;

            // The agent judged the message needs no answer (an ok sticker
            // after it already answered): no fallback, no fallback count.
            if (!anySent && deliveryResult.endedWithoutReply) {
                this.logger.log(
                    `Agent ended without a reply in conversation ${conversationId}`
                );
                // Staff see the silence under the customer's message. The
                // turn's other steps stay out: with no reply to sit under,
                // they would splice under the next, unrelated one.
                const silence = (deliveryResult.activities ?? []).filter(
                    a => a.kind === ENUM_CONVERSATION_ACTIVITY_KIND.NO_REPLY
                );
                if (silence.length)
                    await this.messaging
                        .recordActivities(conversationId, silence)
                        .catch(err =>
                            this.logger.warn(
                                `recordActivities failed for ${conversationId}: ${(err as Error).message}`
                            )
                        );
                return skipped('ended_without_reply');
            }

            // A newer message arrived after a tool ran (too late to supersede
            // this turn) and gets its own follow-up turn: let that answer,
            // rather than sending the fallback line first.
            if (
                !anySent &&
                !(await this.lease.isCurrent(conversationId, myEpoch))
            )
                return skipped('superseded');

            // The bot did answer, but the channel refused it. The fallback
            // line would tell the customer the bot had no answer and count
            // toward handing the chat to staff; the failed reply stays in the
            // inbox for staff to see.
            if (!anySent && sendRefused) return failed('send_failed');

            if (!anySent) {
                const { triggered, conversation: updated } =
                    await this.conversationService.recordFallback(
                        chatbot.id,
                        account.id,
                        senderId,
                        chatbot.handoffFallbackThreshold
                    );
                // Check again right before sending: a message that landed
                // while the fallback was recorded would otherwise get this
                // line and then its own answer. Its turn resets the count.
                if (!(await this.lease.isCurrent(conversationId, myEpoch)))
                    return skipped('superseded');
                if (triggered) {
                    await this.conversationService.triggerHandoff(
                        updated,
                        chatbot.workspace.id,
                        'fallback_threshold',
                        chatbot.primaryLanguage
                    );
                    return delivered(
                        await this.sendHandoffReply(
                            chatbot,
                            account,
                            senderId,
                            conversationId
                        )
                    );
                }
                if (!chatbot.fallbackMessage) return failed('no_reply');
                anySent = await this.sendFallback(
                    chatbot,
                    account,
                    senderId,
                    conversationId
                );
            }

            if (anySent) {
                await this.conversationService.resetFallbackCount(
                    conversationId
                );
                stopTyping();
                // The fallback line is checked too: it often says staff will
                // look into it.
                await this.checkPromises({
                    chatbot,
                    account,
                    senderId,
                    conversationId,
                    myEpoch,
                    customerMessage: texts.join('\n'),
                    reply: deliveryResult.anySent
                        ? sentTexts.join('\n')
                        : (chatbot.fallbackMessage ?? ''),
                    toolNotes: deliveryResult.anySent
                        ? [
                              ...deliveryResult.toolNotes,
                              ...(sentMedia
                                  ? [
                                        `send_media -> ${sentMedia} photo or file delivered with this reply`,
                                    ]
                                  : []),
                          ]
                        : [],
                    record,
                });
            }
            return delivered(anySent);
        } finally {
            stopTyping();
        }
    }

    /**
     * Make what the sent reply claimed true or honest (apps/ai promise_check):
     * a staff promise with no handover becomes a real handover, since the
     * customer was already told; any other unbacked claim (a booking, a
     * reminder) gets apps/ai's honest correction. Never fails the turn.
     * Not run on the out-of-tokens line (no budget for the call) or on
     * scheduled follow-ups (FollowupService).
     */
    private async checkPromises(p: {
        chatbot: any;
        account: any;
        senderId: string;
        conversationId: string;
        myEpoch: number;
        customerMessage: string;
        reply: string;
        toolNotes: string[];
        record: (
            usage: TokenUsageDelta,
            model?: string
        ) => Promise<void> | undefined;
    }): Promise<void> {
        try {
            await this.actOnPromiseCheck(p);
        } catch (err) {
            // The reply already reached the customer: the turn stands.
            this.logger.warn(
                `Promise check failed for ${p.conversationId}: ${(err as Error).message}`
            );
        }
    }

    private async actOnPromiseCheck(
        p: Parameters<ReplyGenerationService['checkPromises']>[0]
    ): Promise<void> {
        if (!p.reply.trim()) return;
        // Handed over during the turn (a tag, a keyword): staff have it.
        const conversation = await this.conversationService.findOneById(
            p.conversationId
        );
        if (!conversation?.botEnabled) return;

        const check = await this.chatbotAIService.checkPromises({
            chatbot_id: p.chatbot.id,
            customer_message: p.customerMessage,
            reply: p.reply,
            tool_results: p.toolNotes,
        });
        if (check.usage) await p.record(check.usage, check.model);

        if (check.unbackedStaff) {
            this.logger.log(
                `Reply promised staff with no handover in ${p.conversationId}: handing over`
            );
            await this.conversationService.triggerHandoff(
                conversation,
                p.chatbot.workspace.id,
                PROMISED_STAFF_HANDOFF_REASON,
                p.chatbot.primaryLanguage
            );
        }
        // A newer message's turn answers with fresh context instead.
        if (
            check.correction &&
            (await this.lease.isCurrent(p.conversationId, p.myEpoch))
        )
            await this.sendBotText(
                p.chatbot,
                p.account,
                p.senderId,
                p.conversationId,
                check.correction
            );
    }

    /**
     * Persist and send the chatbot's fallback line. Used wherever we decide not
     * to (or cannot) produce a real reply — guardrail block, no reply at all,
     * exhausted token budget. Returns whether it reached the customer.
     */
    private async sendFallback(
        chatbot: any,
        account: any,
        senderId: string,
        conversationId: string
    ): Promise<boolean> {
        if (!chatbot.fallbackMessage) return false;
        return this.sendBotText(
            chatbot,
            account,
            senderId,
            conversationId,
            chatbot.fallbackMessage
        );
    }

    /**
     * Tell the customer a person is taking over: the chatbot's handoff
     * message, or a default in its language when it has none. Without it the
     * bot just stops and the customer is left hanging.
     */
    async sendHandoffReply(
        chatbot: any,
        account: any,
        senderId: string,
        conversationId: string
    ): Promise<boolean> {
        return this.sendBotText(
            chatbot,
            account,
            senderId,
            conversationId,
            handoffReplyText(chatbot)
        );
    }

    /** Confirm an opt-out: the shop's own text, else the built-in one, unless turned off. */
    async sendOptOutReply(
        chatbot: any,
        account: any,
        senderId: string,
        conversationId: string
    ): Promise<boolean> {
        const text = await this.moduleRef
            .get(CustomerMarketingService, { strict: false })
            .stopReplyText(chatbot.workspace.id, chatbot);
        // The shop turned the confirmation off: nothing is sent.
        if (text === null) return false;
        return this.sendBotText(
            chatbot,
            account,
            senderId,
            conversationId,
            text
        );
    }

    /** A tracked link's greeting, sent as written when the customer arrives. */
    async sendGreeting(
        chatbot: any,
        account: any,
        senderId: string,
        conversationId: string,
        greeting: string
    ): Promise<boolean> {
        return this.sendBotText(
            chatbot,
            account,
            senderId,
            conversationId,
            greeting
        );
    }

    /** What a marketing "Gửi tin tiếp" button sends, as the shop wrote it. */
    async sendFollowReply(
        chatbot: any,
        account: any,
        senderId: string,
        conversationId: string,
        text: string
    ): Promise<boolean> {
        return this.sendBotText(
            chatbot,
            account,
            senderId,
            conversationId,
            text
        );
    }

    private async sendBotText(
        chatbot: any,
        account: any,
        senderId: string,
        conversationId: string,
        text: string
    ): Promise<boolean> {
        const clientNonce = randomUUID();
        await this.messageRepository.insertPendingOutbound(
            conversationId,
            clientNonce,
            {
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                authorId: chatbot.id,
                text,
                dateSent: new Date(),
            }
        );
        try {
            const adapter = this.registry.get(account.type);
            const { externalId } = await adapter.sendMessage(
                account,
                senderId,
                toText(text)
            );
            await this.messageRepository.markOutboundSent(
                clientNonce,
                externalId
            );
            return true;
        } catch (err) {
            this.logger.error(
                `Bot message send failed for conversation ${conversationId}: ${(err as Error).message}`
            );
            await this.messageRepository.markOutboundFailed(clientNonce);
            return false;
        }
    }

    private async handleGuardrailBlock(
        reason: string,
        chatbot: any,
        account: any,
        senderId: string,
        conversation: any,
        current = true
    ): Promise<boolean> {
        // A tool ran, so a newer message could not supersede the turn: skip
        // the line and let that message's own turn answer. Escalation stays.
        const sent =
            current &&
            (await this.sendFallback(
                chatbot,
                account,
                senderId,
                conversation.id
            ));

        if (chatbot.guardrailEscalateOnBlock) {
            await this.conversationService.triggerHandoff(
                conversation,
                chatbot.workspace.id,
                reason,
                chatbot.primaryLanguage
            );
        }
        return sent;
    }
}
