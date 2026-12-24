import { isAgentSilenced } from '@app/modules/platform/utils/agent-silenced.util';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { botMedia } from '@app/modules/conversation/utils/message-attachment';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { ChatbotAIService } from '@app/modules/chatbot/services/chatbot-ai.service';
import { ChatbotAiSseStreamService } from '@app/modules/chatbot/services/chatbot-ai-sse-stream.service';
import {
    ENUM_MESSAGE_AUTHOR,
    ENUM_MESSAGE_DIRECTION,
} from '@app/modules/conversation/enums/message.enum';
import { MessageRepository } from '@app/modules/conversation/repository/repositories/message.repository';
import { ConversationService } from '@app/modules/conversation/services/conversation.service';
import { HandoffBriefService } from '@app/modules/conversation/services/handoff-brief.service';
import { CustomerService } from '@app/modules/customer/services/customer.service';
import {
    Inject,
    Injectable,
    InternalServerErrorException,
    Logger,
    Optional,
    UnprocessableEntityException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Response as ExpressResponse } from 'express';
import { IncomingMessage } from 'http';
import { ENUM_WIDGET_STATUS_CODE_ERROR } from '../enums/widget.status-code.enum';
import { ENUM_APP_STATUS_CODE_ERROR } from '@app/app/enums/app.status-code.enum';
import {
    AI_USAGE_METER,
    AiUsageMeter,
    ENUM_AI_USAGE_SOURCE,
} from '@app/app/ai-usage-meter.interface';
import { TurnContextService } from './turn-context.service';
import { WidgetSessionService } from './widget-session.service';
import { MessageMediaService } from '@app/modules/conversation/services/message-media.service';
import { HandoffIntentService } from './handoff-intent.service';
import { handoffReplyText } from '../utils/handoff-reply.util';
import { CustomerMarketingService } from '@app/modules/customer/services/customer-marketing.service';
import { TrackedLinkAttributionService } from '@app/modules/customer/services/tracked-link-attribution.service';
import { isMarketingOptOutMessage } from '@app/modules/customer/utils/customer-marketing-opt-out.util';
import { fallbackReplyText } from '../utils/fallback-reply.util';
import { shouldHandOff } from '../utils/handoff-decision.util';
import type { ReplyMedia } from '../interfaces/message-model';
import type { PlatformReferral } from '../interfaces/platform-adapter.interface';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '@app/modules/customer/enums/customer-arrival.enum';
import { CustomerArrivalService } from '@app/modules/customer/services/customer-arrival.service';
import { ICustomerArrivalVisit } from '@app/modules/customer/interfaces/customer-arrival.interface';
import { websiteArrival } from '@app/modules/customer/utils/customer-arrival.util';

export interface IWidgetTurn {
    /** WEBSITE_WIDGET account with `chatbot` and `workspace` populated. */
    account: AccountEntity;
    /** Anonymous id the visitor's browser persists in localStorage. */
    visitorId: string;
    text: string;
    /** Caller-supplied id — resending it must not create a second message. */
    messageId: string;
    /** Uploads staged for this message (WidgetSessionService.mediaFolder). */
    attachments?: { key: string; name?: string }[];
    /** The tracked link the visitor arrived through (`ecb_src`). */
    referral?: PlatformReferral;
    /** The visitor's first page of the visit, as the loader saw it. */
    visit?: ICustomerArrivalVisit;
}

/**
 * Runs one website-widget turn: persist the visitor's message through the same
 * primitives the async pipeline uses, then stream the reply back on the same
 * request.
 *
 * This deliberately does not go through the Inbound Inbox, the 1.5s debounce or
 * the generation lease. Those exist to make platform-pushed webhooks durable, to
 * coalesce bursts arriving on separate requests, and to let a newer message
 * supersede an in-flight generation. A widget turn is one HTTP request the
 * browser is holding open: it is its own durability, there is no burst to
 * coalesce (the UI blocks input while streaming), and nothing to supersede.
 * Routing it through the queue as well would generate the reply twice.
 *
 * What it does share is every piece that owns state — contact point, conversation
 * and message persistence — so a widget conversation is indistinguishable from a
 * Messenger one in the operator inbox.
 */
@Injectable()
export class WidgetChatService {
    private readonly logger = new Logger(WidgetChatService.name);

    constructor(
        private readonly customerService: CustomerService,
        private readonly conversationService: ConversationService,
        private readonly messageRepository: MessageRepository,
        private readonly chatbotAIService: ChatbotAIService,
        private readonly sseStream: ChatbotAiSseStreamService,
        private readonly turnContext: TurnContextService,
        private readonly handoffIntent: HandoffIntentService,
        private readonly messageMedia: MessageMediaService,
        private readonly sessionService: WidgetSessionService,
        private readonly customerMarketing: CustomerMarketingService,
        private readonly attribution: TrackedLinkAttributionService,
        @Optional()
        @Inject(AI_USAGE_METER)
        private readonly meter?: AiUsageMeter,
        @Optional()
        private readonly briefs?: HandoffBriefService,
        @Optional()
        private readonly arrivals?: CustomerArrivalService
    ) {}

    async handleTurn(res: ExpressResponse, turn: IWidgetTurn): Promise<void> {
        const { account, visitorId, text, messageId } = turn;
        const chatbot = account.chatbot;
        if (!chatbot) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_WIDGET_STATUS_CODE_ERROR.NO_CHATBOT_ATTACHED,
                message: 'widget.error.noChatbotAttached',
            });
        }
        if (!text.trim() && !turn.attachments?.length) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_WIDGET_STATUS_CODE_ERROR.EMPTY_MESSAGE,
                message: 'widget.error.emptyMessage',
            });
        }

        // A visitor is recorded once there is something to keep: the opt-out
        // word (so offers stay stopped) or a live tracked link (their
        // source). Otherwise the agent's customer tools record them when
        // they share a name, phone or order.
        const createAnonymous =
            isMarketingOptOutMessage(text) ||
            (!!turn.referral?.code &&
                (await this.attribution.isLive(
                    account.workspace.id,
                    turn.referral.code
                )));
        const { contactPoint, customerId } =
            await this.customerService.resolveContactPoint({
                workspaceId: account.workspace.id,
                platform: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                externalSenderId: visitorId,
                createAnonymous,
            });

        const conversation = await this.conversationService.findOrCreate({
            chatbotId: chatbot.id,
            accountId: account.id,
            senderId: visitorId,
            contactPointId: contactPoint?.id,
        });

        // Stored like a channel photo, so the inbox shows it and the Turn
        // below describes it like any other customer image. A repeated send
        // of the same message already has its copies.
        const repeated =
            !!turn.attachments?.length &&
            !!(await this.messageRepository.findOne({
                conversation: conversation.id,
                externalId: messageId,
            } as never));
        const attachments =
            turn.attachments?.length && !repeated
                ? await this.messageMedia.adopt(
                      this.sessionService.mediaFolder(account.id, visitorId),
                      conversation.id,
                      turn.attachments
                  )
                : [];
        // Every upload failed to copy: nothing is left to answer.
        if (!text.trim() && !attachments.length && !repeated) {
            throw new UnprocessableEntityException({
                statusCode: ENUM_WIDGET_STATUS_CODE_ERROR.EMPTY_MESSAGE,
                message: 'widget.error.emptyMessage',
            });
        }
        const inbound = await this.messageRepository.upsertByExternalId(
            conversation.id,
            messageId,
            {
                direction: ENUM_MESSAGE_DIRECTION.INBOUND,
                authorType: ENUM_MESSAGE_AUTHOR.USER,
                authorId: visitorId,
                text,
                ...(attachments.length ? { attachments } : {}),
                dateSent: new Date(),
            }
        );
        await this.conversationService.touchLastMessage(
            chatbot.id,
            account.id,
            visitorId
        );
        await this.conversationService.reopenIfResolved(conversation);

        // Same rule as platform channels: a message that is only "dừng"
        // stops offers. A failure must not lose the visitor's turn.
        const optedOut = customerId
            ? await this.customerMarketing
                  .recordInbound({
                      customerId,
                      workspaceId: account.workspace.id,
                      text,
                      conversationId: conversation.id,
                      messageId: inbound.id,
                  })
                  .then(r => r.optedOut)
                  .catch((err: unknown) => {
                      this.logger.warn(
                          `Marketing state update failed for ${conversation.id}: ${(err as Error)?.message}`
                      );
                      return false;
                  })
            : false;

        // The tracked link the visitor arrived through becomes their source.
        // The widget's own welcome already greeted them, so no source greeting.
        if (customerId && turn.referral?.code) {
            await this.attribution
                .recordArrival({
                    customerId,
                    workspaceId: account.workspace.id,
                    code: turn.referral.code,
                    conversationId: conversation.id,
                    messageId: inbound.id,
                })
                .catch((err: unknown) =>
                    this.logger.warn(
                        `Tracked link arrival failed for ${conversation.id}: ${(err as Error)?.message}`
                    )
                );
        }

        // "Khách đến từ": the page they chat on and the site that sent them
        // (never throws).
        await this.arrivals?.record({
            workspaceId: account.workspace.id,
            conversationId: conversation.id,
            accountId: account.id,
            messageId: inbound.id,
            signal: websiteArrival(turn.visit),
            // An older cached widget.js sends no visit: still the website.
            fallback: {
                kind: ENUM_CUSTOMER_ARRIVAL_KIND.WEBSITE,
                key: `direct:${account.id}`,
                detail: { from: 'direct' },
            },
            conversationCreatedAt: conversation.createdAt,
        });

        // Handoff: an operator has taken over, so the visitor's message is
        // recorded for the inbox but the bot stays quiet. Their poll picks up
        // the operator's reply.
        if (!conversation.botEnabled) {
            // While the visitor waits for staff, the brief staff read picks
            // up what they asked, as on the other channels (never throws).
            if (conversation.handoffAt)
                await this.briefs?.queue(conversation.id, inbound.id);
            this.endStreamQuietly(res);
            return;
        }

        // A turned-off agent, or one in a suspended workspace, keeps the inbox
        // but does not answer, as on platform channels.
        if (isAgentSilenced(chatbot, account.workspace)) {
            this.endStreamQuietly(res);
            return;
        }

        // The shop switched the bot off for this channel.
        if (account.repliesPaused) {
            this.endStreamQuietly(res);
            return;
        }

        if (optedOut) {
            const reply = await this.customerMarketing.stopReplyText(
                account.workspace.id,
                chatbot
            );
            // The shop turned the confirmation off: the widget stays quiet.
            if (reply === null) {
                this.endStreamQuietly(res);
                return;
            }
            await this.persistReply(conversation.id, reply, []);
            this.streamFallback(res, reply);
            return;
        }

        // The same rule platform channels use (#233).
        const handoffMatch = this.conversationService.detectHandoffKeywords(
            text,
            chatbot.handoffKeywords ?? []
        );
        const handOff = await shouldHandOff(handoffMatch, text, (t, keyword) =>
            this.handoffIntent.wantsPerson(t, keyword)
        );
        if (handOff) {
            this.logger.log(
                `Handoff keyword "${handoffMatch?.keyword}" (${handoffMatch?.source}) in widget conversation ${conversation.id}`
            );
            await this.conversationService.triggerHandoff(
                conversation,
                account.workspace.id,
                'keyword_trigger',
                chatbot.primaryLanguage
            );
            const reply = handoffReplyText(chatbot);
            await this.persistReply(conversation.id, reply, []);
            this.streamFallback(res, reply);
            return;
        }

        // Out of tokens: answer with the fallback line over the same stream the
        // widget is already reading, rather than failing the request. Checked
        // before the turn context, which may describe images with the LLM.
        // No meter is the public build: allowed, and nothing recorded below.
        const budget = (await this.meter?.check(
            account.workspace.id,
            chatbot
        )) ?? { allowed: true };
        if (!budget.allowed) {
            const reply = fallbackReplyText(chatbot);
            await this.persistReply(conversation.id, reply, []);
            this.streamFallback(res, reply);
            return;
        }

        const {
            summary,
            history,
            message,
            usage: describeUsage,
            usageModel: describeModel,
        } = await this.turnContext.build(
            conversation.id,
            { texts: [text], messageIds: [inbound.id] },
            chatbot.id
        );
        // Spent whether or not the reply below succeeds, so booked on its own.
        if (describeUsage) {
            await this.meter
                ?.record({
                    workspaceId: account.workspace.id,
                    usage: describeUsage,
                    source: ENUM_AI_USAGE_SOURCE.WIDGET,
                    chatbotId: chatbot.id,
                    accountId: account.id,
                    platform: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                    model: describeModel ?? chatbot.modelTextName,
                    conversationId: conversation.id,
                })
                .catch((err: unknown) =>
                    this.logger.warn(
                        `Failed to record describe usage for widget conversation ${conversation.id}: ${err}`
                    )
                );
        }

        const abort = new AbortController();
        let upstream: IncomingMessage;
        try {
            upstream = await this.chatbotAIService.streamChat(
                {
                    chatbot_id: chatbot.id,
                    workspace_id: account.workspace.id,
                    user_id: visitorId,
                    provider_id: chatbot.modelProvider,
                    // The typed text plus the photo descriptions and file
                    // notes, as on platform channels.
                    message,
                    conversation_id: conversation.id,
                    customer_id: customerId,
                    contact_point_id: contactPoint?.id,
                    summary,
                    history,
                    zones: { chatbot, conversation },
                },
                abort.signal
            );
        } catch {
            throw new InternalServerErrorException({
                statusCode: ENUM_APP_STATUS_CODE_ERROR.UNKNOWN,
                message: 'chatbot.error.aiBackendUnavailable',
            });
        }

        await this.sseStream.pipe({
            res,
            upstream,
            abort,
            logContext: `widget account ${account.id}`,
            // The widget is the customer's chat: the reply only, never how the
            // agent got there.
            audience: 'customer',
            onFinalize: (assistantText, media) =>
                this.persistReply(conversation.id, assistantText, media),
            onUsage: async usage => {
                await this.meter?.record({
                    workspaceId: account.workspace.id,
                    usage,
                    source: ENUM_AI_USAGE_SOURCE.WIDGET,
                    chatbotId: chatbot.id,
                    accountId: account.id,
                    platform: ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET,
                    model: chatbot.modelTextName,
                    conversationId: conversation.id,
                });
            },
        });
    }

    /**
     * The same window the async pipeline gives the agent, read from Postgres
     * rather than a cache: a widget conversation is durable, and an expiring
     * cache would leave the bot with less context than the operator can see.
     */
    private async persistReply(
        conversationId: string,
        text: string,
        media: ReplyMedia[]
    ): Promise<void> {
        // The row IS the delivery for this channel — the visitor already saw the
        // stream, and their poll reads this back on the next page load.
        const attachments = media.map(botMedia);
        const nonce = randomUUID();
        await this.messageRepository.insertPendingOutbound(
            conversationId,
            nonce,
            {
                authorType: ENUM_MESSAGE_AUTHOR.BOT,
                authorId: 'bot',
                text,
                attachments: attachments.length ? attachments : undefined,
                dateSent: new Date(),
            }
        );
        await this.messageRepository.markOutboundSent(nonce, nonce);
    }

    /**
     * Close the SSE response with a well-formed terminator so the widget's chat
     * client settles instead of hanging on an aborted stream.
     */
    /**
     * Emit one complete UI-message-stream turn carrying `message`, so the widget
     * renders it like any other reply instead of showing a transport error.
     */
    private streamFallback(res: ExpressResponse, message?: string): void {
        if (!message) return this.endStreamQuietly(res);

        const frame = (part: object) => `data: ${JSON.stringify(part)}\n\n`;
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('x-vercel-ai-ui-message-stream', 'v1');
        res.write(frame({ type: 'start', messageId: randomUUID() }));
        res.write(frame({ type: 'text-start', id: 'fallback' }));
        res.write(
            frame({ type: 'text-delta', id: 'fallback', delta: message })
        );
        res.write(frame({ type: 'text-end', id: 'fallback' }));
        res.write(frame({ type: 'finish' }));
        res.write('data: [DONE]\n\n');
        res.end();
    }

    private endStreamQuietly(res: ExpressResponse): void {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('x-vercel-ai-ui-message-stream', 'v1');
        res.write('data: [DONE]\n\n');
        res.end();
    }
}
