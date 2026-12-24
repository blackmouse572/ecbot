import { randomUUID } from 'crypto';
import { AccountTelegramChannelService } from '@app/modules/account/services/account-telegram-channel.service';
import { isMarketingOptOutMessage } from '@app/modules/customer/utils/customer-marketing-opt-out.util';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import {
    IMessageAttachment,
    IMessageReplyTo,
} from '@app/modules/conversation/interfaces/message-media.interface';
import {
    isVisual,
    quoteText,
} from '@app/modules/conversation/utils/message-attachment';
import { AccountService } from '@app/modules/account/services/account.service';
import { isAgentSilenced } from '@app/modules/platform/utils/agent-silenced.util';
import { ChatbotAIService } from '@app/modules/chatbot/services/chatbot-ai.service';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
} from '@app/modules/conversation/enums/message.enum';
import { MessageRepository } from '@app/modules/conversation/repository/repositories/message.repository';
import { HandoffIntentService } from './handoff-intent.service';
import { shouldHandOff } from '../utils/handoff-decision.util';
import { CustomerMarketingService } from '@app/modules/customer/services/customer-marketing.service';
import { MARKETING_FOLLOW_ACTION_ID } from '@app/modules/marketing/constants/marketing-send.constant';
import { MarketingSendService } from '@app/modules/marketing/services/marketing-send.service';
import { TrackedLinkAttributionService } from '@app/modules/customer/services/tracked-link-attribution.service';
import { ReplyGenerationService } from './reply-generation.service';
import { ConversationService } from '@app/modules/conversation/services/conversation.service';
import { MessageMediaService } from '@app/modules/conversation/services/message-media.service';
import { MESSAGE_MEDIA_MAX_BYTES } from '@app/modules/conversation/constants/message-media.constant';
import { CustomerService } from '@app/modules/customer/services/customer.service';
import { CustomerTagClassifierService } from '@app/modules/customer/services/customer-tag-classifier.service';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
    PlatformAttachment,
    PlatformReplyTo,
    PlatformWebhookEvent,
} from '../interfaces/platform-adapter.interface';
import { PlatformAdapter } from '../adapters/platform-adapter.base';
import { PlatformAdapterRegistry } from './platform-adapter.registry';
import { fetchAsBase64 } from '@app/common/utils/fetch-as-base64.util';
import { MessageDebounceService } from './message-debounce.service';
import { ReplyMissedAlertService } from './reply-missed-alert.service';
import { ActionRouter } from './action-router.service';
import { GenerationLeaseService } from './generation-lease.service';
import { InboundEventDedupeService } from './inbound-event-dedupe.service';
import { inboundDedupeKey } from '../utils/inbound-dedupe-key.util';
import {
    SENDER_PROFILE_EMPTY_RETRY_MS,
    SENDER_PROFILE_STALE_MS,
} from '../constants/sender-profile.constant';
import { ANONYMOUS_CHANNELS } from '../../customer/constants/customer.constant';
import { POST_CHAIN_MAX_COMMENTS } from '../constants/post-chain.constant';
import { HAND_BACK_PICKUP_WINDOW_MS } from '../constants/handoff.constant';
import { HandoffBriefService } from '@app/modules/conversation/services/handoff-brief.service';
import { MessageEntity } from '@app/modules/conversation/repository/entities/message.entity';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { opensChatOnly } from '../utils/referral.util';
import { arrivalSignal } from '../utils/arrival-signal.util';
import { CustomerArrivalService } from '@app/modules/customer/services/customer-arrival.service';
import {
    ENUM_INBOUND_DROP,
    ENUM_INBOUND_SKIP,
} from '../constants/inbound-drop.constant';
import { logInboundSkip } from '../utils/inbound-skip.util';
import { InboundDropReporterService } from './inbound-drop-reporter.service';

@Injectable()
export class MessageProcessorService implements OnModuleInit {
    private readonly logger = new Logger(MessageProcessorService.name);

    // Resolved lazily via ModuleRef (see onModuleInit) rather than injected
    // through the constructor, to avoid a PlatformModule <-> ConversationModule
    // forwardRef cycle (see #211). Kept as a plain field (not a getter) so it
    // stays a normal, overridable instance property for unit tests.
    private conversationService: ConversationService;
    // Same: AccountModule's Telegram channel list, resolved in onModuleInit.
    private telegramChannels: AccountTelegramChannelService;

    constructor(
        private readonly accountService: AccountService,
        private readonly messageRepository: MessageRepository,
        private readonly registry: PlatformAdapterRegistry,
        private readonly customerService: CustomerService,
        private readonly customerTagClassifierService: CustomerTagClassifierService,
        private readonly messageDebounceService: MessageDebounceService,
        private readonly actionRouter: ActionRouter,
        private readonly moduleRef: ModuleRef,
        private readonly chatbotAIService: ChatbotAIService,
        private readonly lease: GenerationLeaseService,
        private readonly dedupe: InboundEventDedupeService,
        private readonly messageMedia: MessageMediaService,
        private readonly replyMisses: ReplyMissedAlertService
    ) {}

    onModuleInit(): void {
        this.conversationService = this.moduleRef.get(ConversationService, {
            strict: false,
        });
        this.telegramChannels = this.moduleRef.get(
            AccountTelegramChannelService,
            { strict: false }
        );
    }

    async process(event: PlatformWebhookEvent): Promise<void> {
        if (event.kind === 'channel_admin' && event.channel) {
            await this.telegramChannels.record(
                event.accountKey,
                event.channel,
                new Date(event.timestamp)
            );
            return;
        }

        if (event.kind === 'reaction' && event.reaction) {
            await this.processReaction(
                event.accountKey,
                event.senderId,
                event.reaction,
                event.externalMessageId
            );
            return;
        }

        if (event.kind === 'echo') {
            await this.processEcho(event);
            return;
        }

        if (event.kind === 'delivery' || event.kind === 'read') {
            if (event.receipt) await this.processReceipt(event);
            return;
        }

        // Allow action events (postback/quick_reply) through even when kind
        // != 'message', and a reopened chat that only carries a link or an ad.
        const isReferral = event.kind === 'referral' && !!event.referral;
        const isFollow = event.kind === 'follow' || event.kind === 'unfollow';
        if (
            event.kind !== 'message' &&
            !event.action &&
            !isReferral &&
            !isFollow
        )
            return;
        // A photo, sticker or voice message with no caption is still a
        // customer turn: the agent reads a note on what arrived.
        if (
            !event.text &&
            !event.action &&
            !event.attachments?.length &&
            !isReferral &&
            !isFollow
        )
            return;

        const account = await this.findEventAccount(event.accountKey);
        if (!account) {
            await this.reportNoAccount(
                event.accountKey,
                event.externalMessageId
            );
            return;
        }
        if (this.skipDeletedAccount(account, event.externalMessageId)) return;
        if (!account.chatbot) {
            logInboundSkip(this.logger, {
                reason: ENUM_INBOUND_SKIP.NO_AGENT,
                platform: account.type,
                accountId: account.id,
                externalMessageId: event.externalMessageId,
            });
            return;
        }

        // Shared dedupe seam (candidate 1), keyed on the same
        // (platform, inboundDedupeKey) pair as the Cloud Task name
        // (ADR-0008), but checked here so it covers BOTH ingress paths: the
        // Cloud Tasks-drained direct-to-api path (where it outlasts Cloud
        // Tasks' ~1h task-name dedupe window) and the edge-forwarded path
        // (where it's the only dedupe there is). A
        // redelivery of the same event is a no-op — no side effect below
        // this point may run twice.
        const dedupeKey = inboundDedupeKey(event);
        if (dedupeKey) {
            const claimed = await this.dedupe.claim(account.type, dedupeKey);
            if (!claimed) {
                this.logger.debug(
                    `Duplicate inbound event skipped: platform=${account.type} mid=${event.externalMessageId}`
                );
                return;
            }
        }

        try {
            await this.runTurn(event, account);
        } catch (err) {
            // The claim above marks "this Turn ran". If the Turn throws, the
            // Cloud Tasks retry would read that claim as a platform redelivery and
            // skip the message for good — one transient failure would lose it
            // permanently. Release the claim so the retry actually reruns.
            if (dedupeKey) {
                await this.dedupe.release(account.type, dedupeKey);
            }
            this.logger.error(
                `Inbound turn failed: platform=${account.type} mid=${event.externalMessageId}: ${(err as Error).message}`
            );
            throw err;
        }
    }

    /** The Turn itself: everything past the intake guards and dedupe claim. */
    private async runTurn(
        event: PlatformWebhookEvent,
        account: AccountEntity
    ): Promise<void> {
        const chatbot = account.chatbot;
        const adapter = this.registry.get(account.type);
        const workspaceId = chatbot.workspace.id;

        // A follow or unfollow has no message: it goes on the timeline of a
        // customer the shop already has, and changes nothing else.
        if (event.kind === 'follow' || event.kind === 'unfollow') {
            const known = await this.customerService.findCustomerId(
                workspaceId,
                account.type,
                event.senderId
            );
            if (known) {
                await this.moduleRef
                    .get(CustomerMarketingService, { strict: false })
                    .recordFollow(known, workspaceId, event.kind === 'follow');
            }
            return;
        }

        const { contactPoint, customerId } =
            await this.customerService.resolveContactPoint({
                workspaceId,
                platform: account.type,
                externalSenderId: event.senderId,
                // An anonymous sender (API channel) who opts out is recorded,
                // so offers stay stopped. The built-in words only: a shop's
                // own keyword needs a known customer.
                ...(isMarketingOptOutMessage(event.text)
                    ? { createAnonymous: true }
                    : {}),
            });

        const conversation = await this.conversationService.findOrCreate({
            chatbotId: chatbot.id,
            accountId: account.id,
            senderId: event.senderId,
            contactPointId: contactPoint?.id,
            lastMessageAt: replayedAt(event),
        });

        // A reopened chat (m.me / ig.me link or an ad on an existing thread)
        // has no message to save or answer. It is where the customer came
        // from; a tracked link also reopens the thread, counts the customer
        // coming back and sends its greeting.
        if (event.kind === 'referral') {
            await this.recordSource(event, account, conversation);
            if (!event.referral?.code) return;
            await this.conversationService.reopenIfResolved(conversation);
            await this.recordMarketingInbound({
                customerId,
                workspaceId,
                text: '',
                conversationId: conversation.id,
            });
            const greeting = await this.recordArrival(
                event,
                customerId,
                workspaceId,
                conversation.id
            );
            if (greeting && this.botMayReply(account, conversation)) {
                await this.moduleRef
                    .get(ReplyGenerationService)
                    .sendGreeting(
                        chatbot,
                        account,
                        event.senderId,
                        conversation.id,
                        greeting
                    );
            }
            return;
        }

        // For action events (postback/quick_reply), use the action value as the
        // effective message text so persistence + debounce work unchanged. A
        // marketing follow button's value only says which button it was: the
        // customer's message is its label.
        const followTap = event.action?.id === MARKETING_FOLLOW_ACTION_ID;
        const effectiveText = followTap
            ? (event.text ?? '')
            : (event.action?.value ?? event.text ?? '');

        // Dispatch to a registered handler first; if handled, stop here. A
        // replayed button press is history: its handler already ran, or the
        // moment for it has passed.
        if (event.action && !event.replayed) {
            const handled = await this.actionRouter.dispatch(event.action.id, {
                conversationId: conversation.id,
                senderId: event.senderId,
                value: event.action.value,
            });
            if (handled) return;
        }

        // Supersede the reply in flight before the slower steps below (profile
        // fetch, save, handoff check): a turn that ends with nothing to send
        // checks the lease right before its fallback line, and must see this
        // message there or the customer gets the fallback and then the answer.
        // A failed save is retried by Cloud Tasks, which bumps again.
        if (!event.replayed) {
            try {
                await this.lease.bump(conversation.id);
            } catch (err) {
                this.logger.warn(
                    `lease.bump failed for ${conversation.id}: ${(err as Error).message}`
                );
            }
        }

        await this.refreshSenderProfile(
            adapter,
            account,
            event,
            conversation,
            contactPoint?.id,
            customerId,
            true
        );

        const inbound = event.externalMessageId
            ? await this.messageRepository.upsertByExternalId(
                  conversation.id,
                  event.externalMessageId,
                  {
                      direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                      authorType: ENUM_MESSAGE_AUTHOR.USER,
                      authorId: event.senderId,
                      text: effectiveText,
                      attachments: await this.storeAttachments(
                          adapter,
                          account,
                          conversation.id,
                          event.attachments
                      ),
                      replyTo: await this.storedReplyTo(
                          adapter,
                          account,
                          conversation.id,
                          event.replyTo
                      ),
                      raw: event.raw,
                      dateSent: event.timestamp,
                      replayed: event.replayed ?? false,
                  }
              )
            : undefined;

        await this.conversationService.touchLastMessage(
            chatbot.id,
            account.id,
            event.senderId,
            replayedAt(event)
        );

        // Replayed history is imported, not answered (ADR-0009): nothing below
        // may talk to the customer, reopen the thread or spend tokens.
        if (event.replayed) return;

        this.customerTagClassifierService
            .scheduleAfterMessage(conversation.id, new Date())
            .catch(err =>
                this.logger.warn(
                    `scheduleAfterMessage failed for ${conversation.id}: ${err.message}`
                )
            );

        await this.conversationService.reopenIfResolved(conversation);

        const optedOut = await this.recordMarketingInbound({
            customerId,
            workspaceId,
            text: effectiveText,
            conversationId: conversation.id,
            messageId: inbound?.id,
        });
        const greeting = await this.recordArrival(
            event,
            customerId,
            workspaceId,
            conversation.id,
            inbound?.id
        );
        await this.recordSource(event, account, conversation, inbound?.id);

        // A turned-off agent (a builder draft not activated yet, or one the
        // owner deactivated) or one in a suspended workspace keeps its inbox,
        // like a conversation with the bot disabled, but does not answer.
        const skipped = {
            platform: account.type,
            accountId: account.id,
            workspaceId,
            conversationId: conversation.id,
            externalMessageId: event.externalMessageId,
        };
        if (event.unanswerable) {
            logInboundSkip(this.logger, {
                reason: ENUM_INBOUND_SKIP.NO_REPLY_PATH,
                ...skipped,
            });
            return;
        }

        if (isAgentSilenced(chatbot, chatbot.workspace)) {
            logInboundSkip(this.logger, {
                reason: ENUM_INBOUND_SKIP.AGENT_SILENCED,
                ...skipped,
            });
            return;
        }

        if (account.repliesPaused) {
            logInboundSkip(this.logger, {
                reason: ENUM_INBOUND_SKIP.REPLIES_PAUSED,
                ...skipped,
            });
            return;
        }

        if (!conversation.botEnabled) {
            logInboundSkip(this.logger, {
                reason: ENUM_INBOUND_SKIP.BOT_DISABLED,
                ...skipped,
            });
            // The customer kept writing while they wait for staff: the brief
            // staff read picks up what they asked (never throws).
            if (conversation.handoffAt && !event.replayed) {
                await this.moduleRef
                    .get(HandoffBriefService, { strict: false })
                    ?.queue(conversation.id, inbound?.id ?? randomUUID());
            }
            return;
        }

        // A message that is only "dừng" stopped offers above: confirm it once,
        // in place of an agent reply.
        if (optedOut) {
            await this.moduleRef
                .get(ReplyGenerationService)
                .sendOptOutReply(
                    chatbot,
                    account,
                    event.senderId,
                    conversation.id
                );
            return;
        }

        // A "Gửi tin tiếp" button under an offer: the bot sends the message
        // the shop wrote for it, in place of an agent reply.
        const followReply =
            followTap && event.action?.value
                ? await this.marketingFollowReply(
                      event.action.value,
                      workspaceId,
                      customerId,
                      chatbot.primaryLanguage ?? 'vi',
                      conversation.id
                  )
                : null;
        if (followReply) {
            await this.moduleRef
                .get(ReplyGenerationService)
                .sendFollowReply(
                    chatbot,
                    account,
                    event.senderId,
                    conversation.id,
                    followReply
                );
            return;
        }

        // The source's greeting, then the agent, unless the message only
        // carried the link (Get Started, /start): the greeting is the reply.
        if (greeting) {
            await this.moduleRef
                .get(ReplyGenerationService)
                .sendGreeting(
                    chatbot,
                    account,
                    event.senderId,
                    conversation.id,
                    greeting
                );
            if (opensChatOnly(event)) return;
        }

        // Backstop for a Turn that never runs or dies before sending: check
        // this message five minutes from now. Deliberate silences (bot off,
        // resolved, silenced agent, opt-out, greeting-only) returned above.
        // Non-fatal: retrying the whole inbound Turn here would resend a
        // greeting or opt-out reply the customer already got.
        if (inbound?.id) {
            this.replyMisses
                .scheduleCheck(inbound.id)
                .catch((err: unknown) =>
                    this.logger.warn(
                        `reply-missed check not scheduled for ${inbound.id}: ${(err as Error).message}`
                    )
                );
        }

        let typing = false;
        const startTyping = () => {
            if (!chatbot.typingIndicator || typing) return;
            typing = true;
            adapter.startTyping(account, event.senderId, true).catch(() => {});
        };

        const handoffMatch = this.conversationService.detectHandoffKeywords(
            effectiveText,
            chatbot.handoffKeywords ?? []
        );
        // The intent check can take seconds: show the customer the bot is typing.
        if (handoffMatch?.source === 'default') startTyping();
        const handOff = await shouldHandOff(
            handoffMatch,
            effectiveText,
            (text, keyword) =>
                this.moduleRef
                    .get(HandoffIntentService)
                    .wantsPerson(text, keyword)
        );
        if (handOff) {
            this.logger.log(
                `Handoff keyword "${handoffMatch?.keyword}" (${handoffMatch?.source}) in conversation ${conversation.id}`
            );
            await this.conversationService.triggerHandoff(
                conversation,
                chatbot.workspace.id,
                'keyword_trigger',
                chatbot.primaryLanguage
            );
            // The customer asked for a person: say one is coming, so they are
            // not left with no reply at all.
            await this.moduleRef
                .get(ReplyGenerationService)
                .sendHandoffReply(
                    chatbot,
                    account,
                    event.senderId,
                    conversation.id
                );
            return;
        }

        if (chatbot.autoRead) {
            adapter.markRead(account, event.senderId).catch(() => {});
        }

        // Start typing here rather than waiting for ReplyGenerationService: the
        // inbound leg (webhook -> queue -> debounce) is several seconds on its
        // own, and starting only at generation time left the thread visibly
        // dead for all of it. Safe at this point — bot-disabled and handoff both
        // returned above, so a reply really is coming. ReplyGenerationService
        // still owns the refresh interval and stopTyping().
        startTyping();

        await this.queueTurn({
            conversationId: conversation.id,
            senderId: event.senderId,
            customerId,
            contactPointId: contactPoint?.id,
            text: effectiveText,
            messageId: inbound?.id,
        });
    }

    /**
     * Staff switched the bot back on without answering the customer's last
     * messages: queue them the way they were not queued on arrival, so the
     * bot answers them now. Quiet past the platforms' 24-hour reply window.
     * The keyword handoff in runTurn is skipped on purpose: staff just had
     * the chat, so a leftover "cho tôi gặp người" goes to the model, which
     * can still hand over with a tag, instead of bouncing straight back.
     */
    async pickUpUnanswered(
        conversationId: string,
        rows: MessageEntity[]
    ): Promise<void> {
        const newest = rows.at(-1);
        if (
            !newest ||
            Date.now() - new Date(newest.dateSent).getTime() >
                HAND_BACK_PICKUP_WINDOW_MS
        ) {
            return;
        }
        const conversation = await this.conversationService.findOneById(
            conversationId,
            { populate: ['contactPoint', 'contactPoint.customer'] } as any
        );
        if (!conversation?.botEnabled) return;
        const account = await this.accountService.findOne(
            {
                id:
                    (conversation.account as any)?.id ??
                    (conversation.account as any),
            },
            { populate: ['chatbot', 'chatbot.workspace'] }
        );
        if (!account?.chatbot || !this.botMayReply(account, conversation)) {
            return;
        }
        for (const m of rows) {
            await this.queueTurn({
                conversationId,
                senderId: conversation.senderId,
                customerId: conversation.contactPoint?.customer?.id ?? null,
                contactPointId: conversation.contactPoint?.id,
                text: m.text ?? '',
                messageId: m.id,
            });
        }
    }

    /** Add one customer message to the burst the next reply answers. */
    private async queueTurn(job: {
        conversationId: string;
        senderId: string;
        customerId: string | null;
        contactPointId?: string | null;
        text: string;
        messageId?: string;
    }): Promise<void> {
        // POC: the burst buffer + debounce timer live in the edge Durable
        // Object when POC_EDGE_DEBOUNCE_URL is set. If the edge does not take
        // the message, the in-process debounce does, so the bot still replies.
        if (
            process.env.POC_EDGE_DEBOUNCE_URL &&
            (await this.handOffToEdgeDebounce(job))
        ) {
            return;
        }
        this.messageDebounceService
            .schedule(
                job.conversationId,
                job.senderId,
                job.customerId,
                job.contactPointId,
                job.text,
                job.messageId
            )
            .catch(err =>
                this.logger.warn(
                    `messageDebounce.schedule failed for ${job.conversationId}: ${err.message}`
                )
            );
    }

    /**
     * Journey stage, last message date and the "dừng" opt-out. A failure
     * logs and lets the agent answer as usual: the turn must not be lost.
     */
    private async recordMarketingInbound(input: {
        customerId?: string;
        workspaceId: string;
        text: string;
        conversationId: string;
        messageId?: string;
    }): Promise<boolean> {
        const { customerId, ...rest } = input;
        if (!customerId) return false;
        try {
            const { optedOut } = await this.moduleRef
                .get(CustomerMarketingService, { strict: false })
                .recordInbound({ customerId, ...rest });
            return optedOut;
        } catch (err: unknown) {
            this.logger.warn(
                `Marketing state update failed for ${input.conversationId}: ${(err as Error)?.message}`
            );
            return false;
        }
    }

    /** The message a follow button sends. Never throws: on a failure the
     *  agent answers the tap instead. */
    private async marketingFollowReply(
        value: string,
        workspaceId: string,
        customerId: string | undefined,
        language: string,
        conversationId: string
    ): Promise<string | null> {
        try {
            return await this.moduleRef
                .get(MarketingSendService, { strict: false })
                .followReply(value, workspaceId, customerId, language);
        } catch (err: unknown) {
            this.logger.warn(
                `Marketing follow button failed for ${conversationId}: ${(err as Error)?.message}`
            );
            return null;
        }
    }

    /** #503: the tracked link code the customer arrived with becomes their
     *  source. Returns the greeting to send for a new visit. Never throws: a
     *  failure here must not cost the customer a reply. */
    private async recordArrival(
        event: PlatformWebhookEvent,
        customerId: string | undefined,
        workspaceId: string,
        conversationId: string,
        messageId?: string
    ): Promise<string | null> {
        const code = event.referral?.code;
        if (!code || !customerId) return null;
        try {
            const arrival = await this.moduleRef
                .get(TrackedLinkAttributionService, { strict: false })
                .recordArrival({
                    customerId,
                    workspaceId,
                    code,
                    conversationId,
                    messageId,
                });
            return arrival?.greeting ?? null;
        } catch (err: unknown) {
            this.logger.warn(
                `Tracked link arrival failed for ${conversationId}: ${(err as Error)?.message}`
            );
            return null;
        }
    }

    /** "Khách đến từ": where the customer came from, or Nhắn thẳng for a
     *  new chat. Never throws: a failure must not cost the customer a reply. */
    private async recordSource(
        event: PlatformWebhookEvent,
        account: AccountEntity,
        conversation: ConversationEntity,
        messageId?: string
    ): Promise<void> {
        try {
            await this.moduleRef
                .get(CustomerArrivalService, { strict: false })
                .record({
                    workspaceId: account.chatbot.workspace.id,
                    conversationId: conversation.id,
                    accountId: account.id,
                    messageId,
                    signal: arrivalSignal(event),
                    conversationCreatedAt: conversation.createdAt,
                });
        } catch (err: unknown) {
            this.logger.warn(
                `Arrival not recorded for ${conversation.id}: ${(err as Error)?.message}`
            );
        }
    }

    private botMayReply(
        account: AccountEntity,
        conversation: { botEnabled: boolean }
    ): boolean {
        const chatbot = account.chatbot;
        return (
            !isAgentSilenced(chatbot, chatbot.workspace) &&
            !account.repliesPaused &&
            conversation.botEnabled
        );
    }

    /**
     * Hand one message to the edge debounce (runTurn already bumped the
     * lease when the message was saved). Resolves false
     * when the edge did not accept it (non-2xx or unreachable), so the caller
     * can fall back; never throws, so one failure cannot abort the rest of the
     * webhook batch.
     */
    private async handOffToEdgeDebounce(job: {
        conversationId: string;
        senderId: string;
        /** Null for an anonymous channel sender. */
        customerId: string | null;
        contactPointId?: string | null;
        text: string;
        messageId?: string;
    }): Promise<boolean> {
        try {
            const res = await fetch(
                `${process.env.POC_EDGE_DEBOUNCE_URL}/internal/debounce`,
                {
                    method: 'POST',
                    headers: {
                        'content-type': 'application/json',
                        'x-internal-secret':
                            process.env.POC_EDGE_INTERNAL_SECRET ?? '',
                    },
                    body: JSON.stringify(job),
                }
            );
            if (res.ok) return true;
            this.logger.warn(
                `edge debounce refused ${job.conversationId} with ${res.status}, falling back to in-process debounce`
            );
        } catch (err) {
            this.logger.warn(
                `edge debounce POST failed for ${job.conversationId}: ${(err as Error).message}, falling back to in-process debounce`
            );
        }
        return false;
    }

    /**
     * Fill the conversation's sender name/avatar from the platform, at most
     * once per SENDER_PROFILE_STALE_MS. Shared by the customer-message and echo
     * paths. A lookup that finds no identity is retried after
     * SENDER_PROFILE_EMPTY_RETRY_MS instead of caching "nobody" for a week.
     */
    private async refreshSenderProfile(
        adapter: PlatformAdapter,
        account: AccountEntity,
        event: PlatformWebhookEvent,
        conversation: ConversationEntity,
        contactPointId: string,
        customerId: string,
        fromCustomer = false
    ): Promise<void> {
        try {
            const fetchedAt = conversation.senderProfileFetchedAt;
            if (
                fetchedAt &&
                Date.now() - fetchedAt.getTime() <= SENDER_PROFILE_STALE_MS &&
                !(await this.isFirstWordFromNamelessCustomer(
                    account,
                    event,
                    conversation,
                    fromCustomer
                ))
            ) {
                return;
            }

            const profile = await adapter.fetchSenderProfile(
                account,
                event.senderId
            );
            const senderName = profile.name ?? event.senderName;
            if (!senderName && !profile.avatar) {
                // Nothing found (or the adapter swallowed a failure): stamp
                // only a backdated fetch time, so the next lookup comes after
                // SENDER_PROFILE_EMPTY_RETRY_MS rather than a week.
                const retryAt = new Date(
                    Date.now() -
                        SENDER_PROFILE_STALE_MS +
                        SENDER_PROFILE_EMPTY_RETRY_MS
                );
                await this.conversationService.updateSenderProfile(
                    conversation.id,
                    { senderProfileFetchedAt: retryAt }
                );
                conversation.senderProfileFetchedAt = retryAt;
                return;
            }

            const avatarBase64 = profile.avatar
                ? await fetchAsBase64(profile.avatar)
                : undefined;
            // No avatar on the profile clears it. One that can't be
            // downloaded or read keeps the stored one.
            const avatarPatch =
                profile.avatar && !avatarBase64
                    ? {}
                    : { senderAvatar: avatarBase64 ?? null };
            const now = new Date();

            await this.conversationService.updateSenderProfile(
                conversation.id,
                {
                    senderName,
                    ...avatarPatch,
                    senderProfileFetchedAt: now,
                }
            );
            // No contact point when the workspace is at its customer limit:
            // the conversation still gets the name, no customer is recorded.
            if (contactPointId) {
                await this.customerService.updateContactPointProfile(
                    contactPointId,
                    {
                        displaySenderName: senderName,
                        ...avatarPatch,
                        fetchedAt: now,
                    }
                );
                await this.customerService.fillCustomerNameIfEmpty(
                    customerId,
                    senderName
                );
            }

            Object.assign(conversation, {
                senderName,
                ...avatarPatch,
                senderProfileFetchedAt: now,
            });
        } catch (e) {
            this.logger.warn(
                `fetchSenderProfile failed for account=${account.type} sender=${event.senderId}: ${(e as Error).message}`
            );
        }
    }

    /**
     * A page-first conversation is looked up on the page's own message,
     * before Instagram shares the profile, and that empty lookup starts the
     * retry window. The customer's first live message skips the window once,
     * so a lookup that can never succeed still costs one extra call per
     * conversation, not one per message. Imported history keeps the window
     * (a burst must not fan out into Graph calls), and anonymous channels
     * never get a name.
     */
    private async isFirstWordFromNamelessCustomer(
        account: AccountEntity,
        event: PlatformWebhookEvent,
        conversation: ConversationEntity,
        fromCustomer: boolean
    ): Promise<boolean> {
        if (
            !fromCustomer ||
            event.replayed ||
            conversation.senderName ||
            ANONYMOUS_CHANNELS.has(account.type)
        ) {
            return false;
        }
        // Runs before this message is saved, so any inbound row is older.
        return !(await this.messageRepository.findLatestInbound(
            conversation.id
        ));
    }

    /**
     * What the message answers, as stored: a quoted message is matched to
     * our copy, so the inbox and later Turns can show what it said.
     */
    private async storedReplyTo(
        adapter: PlatformAdapter,
        account: AccountEntity,
        conversationId: string,
        replyTo: PlatformReplyTo | undefined
    ): Promise<IMessageReplyTo | undefined> {
        if (replyTo?.kind === 'post')
            return this.storedPost(adapter, account, replyTo);
        if (replyTo?.kind !== 'message') return replyTo;
        const externalId = replyTo.externalMessageId;
        const quoted = await this.messageRepository.findByExternalId(
            conversationId,
            externalId
        );
        if (!quoted) return { kind: 'message', externalId };
        return {
            kind: 'message',
            externalId,
            messageId: quoted.id,
            text: quoteText(quoted.text),
            fromCustomer: quoted.direction === ENUM_MESSAGE_DIRECTION.INBOUND,
        };
    }

    /**
     * The post a comment sits under, and every comment between them, read
     * once when the comment arrives so the inbox and every later Turn know
     * what "this" refers to. The chain is walked up from the comment answered
     * through each comment's parent (one read per layer) and stops at the
     * post, at a comment we cannot read (private author, deleted), or at
     * {@link POST_CHAIN_MAX_COMMENTS} as a guard against a looping chain. A
     * post we cannot read leaves the comment as it is.
     */
    private async storedPost(
        adapter: PlatformAdapter,
        account: AccountEntity,
        replyTo: Extract<PlatformReplyTo, { kind: 'post' }>
    ): Promise<IMessageReplyTo> {
        const answered = replyTo.externalMessageId;
        const rootId = replyTo.rootExternalId ?? answered;
        const read = async (id: string) => {
            try {
                return await adapter.fetchPost?.(account, id);
            } catch (err) {
                this.logger.warn(
                    `fetchPost ${id} failed for account=${account.id}: ${(err as Error).message}`
                );
                return undefined;
            }
        };
        const walk = async () => {
            const chain: { author?: string; text?: string }[] = [];
            const seen = new Set<string>();
            let id: string | undefined = answered;
            while (
                id &&
                id !== rootId &&
                !seen.has(id) &&
                chain.length < POST_CHAIN_MAX_COMMENTS
            ) {
                seen.add(id);
                const comment = await read(id);
                if (!comment) break;
                chain.unshift({
                    ...(comment.author && { author: comment.author }),
                    ...(comment.text && { text: comment.text }),
                });
                id = comment.parentId;
            }
            return chain.filter(c => c.author || c.text);
        };
        const [root, comments] = await Promise.all([read(rootId), walk()]);
        return {
            kind: 'post',
            externalId: answered,
            ...(root?.author && { author: root.author }),
            ...(root?.text && { text: root.text }),
            ...(root?.url && { url: root.url }),
            ...(comments.length && { comments }),
        };
    }

    /**
     * Copy each image, sticker and story into our own storage: platform links
     * expire or need credentials. On any failure it keeps its platform link,
     * so the turn still goes through. The platform `raw` payload is not kept here —
     * it already lives on the message's `raw`.
     */
    private async storeAttachments(
        adapter: PlatformAdapter,
        account: AccountEntity,
        conversationId: string,
        attachments?: PlatformAttachment[]
    ): Promise<IMessageAttachment[] | undefined> {
        if (!attachments?.length) return undefined;
        return Promise.all(
            attachments.map(async ({ type, url, emoji, raw }) => {
                const kept: IMessageAttachment = {
                    type,
                    ...(url && { url }),
                    ...(emoji && { emoji }),
                };
                if (!isVisual(kept)) return kept;
                try {
                    const media = await adapter.fetchMedia(account, {
                        type,
                        url,
                        raw,
                    });
                    if (
                        !media?.mime.startsWith('image/') ||
                        media.data.length > MESSAGE_MEDIA_MAX_BYTES
                    )
                        return kept;
                    const saved = await this.messageMedia.saveImage(
                        conversationId,
                        media
                    );
                    return { ...saved, type, ...(emoji && { emoji }) };
                } catch (err) {
                    this.logger.warn(
                        `Storing inbound image failed for ${conversationId}: ${(err as Error).message}`
                    );
                    return kept;
                }
            })
        );
    }

    /**
     * The account an event is for, by its page or bot id. Deleted accounts are
     * found too, on purpose: a deleted account keeps its row (soft delete), and
     * `skipDeletedAccount` turns its events into a normal skip. Filtering them
     * out here would file every event as a NO_ACCOUNT drop in Sentry instead.
     */
    private findEventAccount(
        accountKey: string
    ): Promise<AccountEntity | null> {
        return this.accountService.findOne(
            { externalId: accountKey },
            { populate: ['chatbot', 'chatbot.workspace'] }
        );
    }

    /**
     * Events for a deleted account are a normal skip: nothing is stored, the
     * agent does not reply, and nothing goes to Sentry. Any account type: a
     * deleted workspace's accounts are deleted too.
     */
    private skipDeletedAccount(
        account: AccountEntity,
        externalMessageId?: string
    ): boolean {
        if (!account.deletedAt) return false;
        logInboundSkip(this.logger, {
            reason: ENUM_INBOUND_SKIP.ACCOUNT_DELETED,
            platform: account.type,
            accountId: account.id,
            externalMessageId,
        });
        return true;
    }

    /**
     * A message for a page or bot with no linked account. The task carries no
     * platform, so the drop is filed under `unknown`, tagged with the page id.
     */
    private async reportNoAccount(
        accountKey: string,
        externalMessageId?: string
    ): Promise<void> {
        await this.moduleRef
            .get(InboundDropReporterService, { strict: false })
            .report({
                reason: ENUM_INBOUND_DROP.NO_ACCOUNT,
                platform: 'unknown',
                accountKey,
                externalMessageId,
            });
    }

    /**
     * Persist what the page said. Echoes carry an operator's reply typed in
     * the platform's own inbox, or history replayed by adapter.reconcile();
     * either way it belongs in the thread as an outbound message. Stored, and
     * nothing more — an echo is not a customer turn, so no debounce, no lease
     * bump, no reply.
     *
     * Skips echoes of our own sends: ReplyGenerationService already wrote
     * those at send time under the same externalId, so persisting again would
     * race that write for the (conversation, externalId) unique index.
     */
    private async processEcho(event: PlatformWebhookEvent): Promise<void> {
        if (event.sentByUs) {
            this.logger.debug(
                `Echo skipped (our own send): mid=${event.externalMessageId}`
            );
            return;
        }
        if (!event.text || !event.externalMessageId) {
            this.logger.debug(
                `Echo skipped (no text or id): mid=${event.externalMessageId}`
            );
            return;
        }

        const account = await this.findEventAccount(event.accountKey);
        if (!account) return;
        if (this.skipDeletedAccount(account, event.externalMessageId)) return;
        if (!account.chatbot) return;

        const { contactPoint, customerId } =
            await this.customerService.resolveContactPoint({
                workspaceId: account.chatbot.workspace.id,
                platform: account.type,
                externalSenderId: event.senderId,
            });

        const conversation = await this.conversationService.findOrCreate({
            chatbotId: account.chatbot.id,
            accountId: account.id,
            senderId: event.senderId,
            contactPointId: contactPoint?.id,
            lastMessageAt: replayedAt(event),
        });

        // A page-first import creates the conversation here, so this path
        // must name the customer too, or the thread stays anonymous.
        await this.refreshSenderProfile(
            this.registry.get(account.type),
            account,
            event,
            conversation,
            contactPoint?.id,
            customerId
        );

        await this.messageRepository.upsertByExternalId(
            conversation.id,
            event.externalMessageId,
            {
                direction: ENUM_MESSAGE_DIRECTION.OUTBOUND,
                authorType: ENUM_MESSAGE_AUTHOR.OPERATOR,
                authorId: event.recipientId,
                text: event.text,
                raw: event.raw,
                dateSent: event.timestamp,
            }
        );

        // Imported history replays oldest first, so a thread that ends with a
        // page reply is dated by that reply.
        if (event.replayed) {
            await this.conversationService.touchLastMessage(
                account.chatbot.id,
                account.id,
                event.senderId,
                replayedAt(event)
            );
        }
    }

    /**
     * Persist an inbound reaction on the message it targets, in the
     * conversation the reactor already has. A reaction alone never creates a
     * conversation or customer: with no conversation, or the message not
     * stored (older than our history, or out of order), it is a no-op.
     */
    /**
     * A delivery or read receipt moves the conversation's watermark. Receipts
     * are frequent and carry nothing to answer, so an unknown or deleted
     * channel is skipped quietly instead of reported.
     */
    private async processReceipt(event: PlatformWebhookEvent): Promise<void> {
        const account = await this.findEventAccount(event.accountKey);
        if (!account?.chatbot || account.deletedAt) return;

        const conversation = await this.conversationService.findBySender(
            account.chatbot.id,
            account.id,
            event.senderId
        );
        if (!conversation || !event.receipt) return;

        await this.conversationService.recordCustomerReceipt(
            conversation.id,
            event.kind === 'read' ? 'read' : 'delivery',
            event.receipt
        );
    }

    private async processReaction(
        accountKey: string,
        senderId: string,
        reaction: NonNullable<PlatformWebhookEvent['reaction']>,
        externalMessageId?: string
    ): Promise<void> {
        const account = await this.findEventAccount(accountKey);
        if (!account) {
            await this.reportNoAccount(accountKey, externalMessageId);
            return;
        }
        if (this.skipDeletedAccount(account, externalMessageId)) return;
        if (!account.chatbot) {
            this.logger.debug(
                `Account ${account.id} has no chatbot — skipping reaction`
            );
            return;
        }

        const conversation = await this.conversationService.findBySender(
            account.chatbot.id,
            account.id,
            senderId
        );
        if (!conversation) {
            this.logger.debug(
                `Reaction from a sender with no conversation: account=${account.id}`
            );
            return;
        }

        const message = await this.messageRepository.applyReaction(
            conversation.id,
            reaction.messageId,
            {
                emoji: reaction.emoji,
                actorType: 'customer',
                actorId: senderId,
                action: reaction.action,
            }
        );

        if (!message) {
            this.logger.debug(
                `Reaction target message not found: conversation=${conversation.id} externalId=${reaction.messageId}`
            );
        }
    }
}

/**
 * When replayed history was said: it dates the thread, so an import doesn't
 * float old chats to the top of the inbox. Undefined for a live event (now).
 * The event crossed a JSON hop, so `timestamp` may be a string.
 */
function replayedAt(event: PlatformWebhookEvent): Date | undefined {
    if (!event.replayed || !event.timestamp) return undefined;
    const at = new Date(event.timestamp);
    return Number.isNaN(at.getTime()) ? undefined : at;
}
