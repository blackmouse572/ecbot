import { captureCaughtError } from '@app/app/utils/provider-failure.util';
import { uploadLimits } from '../../constants/upload-limits.constant';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountService } from '@app/modules/account/services/account.service';
import { HttpService } from '@nestjs/axios';
import {
    Injectable,
    Logger,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    AdapterCapabilities,
    Button,
    OutboundMessage,
    decodeActionPayload,
    encodeActionPayload,
    isTextCard,
} from '../../interfaces/message-model';
import {
    PlatformConversation,
    PlatformMessage,
    PlatformOAuthCapability,
    PlatformOAuthTokens,
    PlatformOwnerProfile,
    PlatformUserProfile,
    PlatformWebhookEvent,
    PlatformWebhookEventKind,
} from '../../interfaces/platform-adapter.interface';
import {
    verifyMetaChallenge,
    verifyMetaSignature,
} from '../meta/meta-webhook.util';
import {
    metaAttachments,
    metaReceipt,
    metaReferral,
    metaReplyTo,
} from '../meta/meta-message.util';
import { HISTORY_IMPORT_MAX_CONVERSATION_PAGES } from '../../constants/history-import.constant';
import { PlatformAdapter } from '../platform-adapter.base';
import type {
    ILearnRead,
    ILearnReadOptions,
} from '../../interfaces/learn-read.interface';
import {
    chatLinesFromEvents,
    metaHoursText,
    profileLine,
} from '../../utils/learn-read.util';
import {
    MessengerMessagingEvent,
    MessengerSendApiResponse,
    MessengerUserProfile,
    MessengerWebhookPayload,
} from './messenger.types';

const GRAPH_API_BASE = 'https://graph.facebook.com';
const DEFAULT_API_VERSION = 'v21.0';
const MESSAGE_LIMIT = 2000;
/** Conversation-list pages (25 each) one reconcile sweep reads per Page. */
const RECONCILE_MAX_CONVERSATION_PAGES = 40;
/** `me/conversations` returns this many a page. */
const LEARN_CONVERSATION_PAGE_SIZE = 25;
const BUTTON_TEMPLATE_TEXT_LIMIT = 640;

// Webhook `object` per Meta product, for the ones that reach this adapter by
// mistake. Messenger is `page`; these carry their own callback URL.
const META_OBJECT_PLATFORM: Record<string, string> = {
    instagram: 'instagram',
    threads: 'threads',
    whatsapp_business_account: 'whatsapp',
};

@Injectable()
export class MessengerPlatformAdapter extends PlatformAdapter {
    readonly type = ENUM_ACCOUNT_TYPE.FACEBOOK_PAGE;
    readonly capabilities: AdapterCapabilities = {
        reply: { audience: 'private', maxChars: MESSAGE_LIMIT },
        cards: true,
        buttons: true,
        quickReplies: true,
        media: true,
        editMessage: false,
        deleteMessage: false,
        reactions: { inbound: true, outbound: true },
        typing: true,
        freeMessageWindowHours: 24,
        markRead: true,
        replyTo: true,
        // Messenger shows JPEG, PNG and GIF photos and takes any file up to 25 MB.
        uploads: uploadLimits(['image/jpeg', 'image/png', 'image/gif'], true),
    };

    private readonly logger = new Logger(MessengerPlatformAdapter.name);
    private readonly apiVersion: string;
    private readonly appSecret: string;
    private readonly verifyToken: string;
    private readonly appId: string;

    constructor(
        private readonly config: ConfigService,
        private readonly httpService: HttpService,
        private readonly accountService: AccountService
    ) {
        super();
        this.apiVersion =
            this.config.get<string>('facebook.graphApiVersion') ??
            DEFAULT_API_VERSION;
        this.appSecret = this.config.get<string>('facebook.appSecret');
        this.verifyToken = this.config.get<string>('facebook.webhookSecret');
        this.appId = this.config.get<string>('facebook.appId');
    }

    private token(account: AccountEntity): string {
        return this.accountService.decryptToken(account.accessToken);
    }

    private graphUrl(endpoint: string): string {
        return `${GRAPH_API_BASE}/${this.apiVersion}/${endpoint}`;
    }

    // ----- oauth -----

    readonly oauth: PlatformOAuthCapability = {
        exchangeCode: async (): Promise<PlatformOAuthTokens> => {
            throw new UnprocessableEntityException({
                message: 'platform.error.useOAuthService',
                statusCode: 422,
            });
        },
        refresh: async (account): Promise<PlatformOAuthTokens> => ({
            accessToken: this.token(account),
            refreshToken: account.refreshToken,
            expiresAt: account.tokenExpiresAt,
        }),
        getOwnerProfile: async (account): Promise<PlatformOwnerProfile> => {
            const data = await this.httpGet<{
                id: string;
                name: string;
                picture?: { data?: { url?: string } };
                link?: string;
            }>(this.graphUrl('me'), {
                access_token: this.token(account),
                fields: 'id,name,picture,link',
            });
            return {
                id: data.id,
                name: data.name,
                avatar: data.picture?.data?.url,
                link: data.link,
            };
        },
    };

    // ----- webhook -----

    verifyChallenge(req: Request): Response | null {
        return verifyMetaChallenge(req, this.verifyToken);
    }

    verifySignature(
        rawBody: string,
        headers: Headers | Record<string, string>
    ): boolean {
        return verifyMetaSignature(rawBody, headers, this.appSecret);
    }

    parse(rawBody: string): PlatformWebhookEvent[] {
        let payload: MessengerWebhookPayload;
        try {
            payload = JSON.parse(rawBody);
        } catch {
            return [];
        }
        if (!payload || typeof payload !== 'object') return [];
        if (payload.object !== 'page' || !Array.isArray(payload.entry)) {
            // Meta gives each app product its own callback URL (see
            // docs/platforms.md). One pointed at this slug arrives here, where
            // the Messenger envelope would parse into nothing — say which slug
            // it belongs on instead of dropping it silently.
            const slug = META_OBJECT_PLATFORM[payload.object];
            this.logger.warn(
                slug
                    ? `Meta ${payload.object} payload received on the messenger webhook — point that product's callback URL at /webhooks/${slug}`
                    : `Meta payload object "${payload.object}" received on the messenger webhook — expected "page", dropped`
            );
            return [];
        }
        const events: PlatformWebhookEvent[] = [];
        for (const entry of payload.entry) {
            for (const event of entry.messaging ?? []) {
                events.push(this.normalizeEvent(entry.id, event));
            }
        }
        return events;
    }

    private normalizeEvent(
        pageId: string,
        event: MessengerMessagingEvent
    ): PlatformWebhookEvent {
        let kind: PlatformWebhookEventKind = 'unknown';
        let externalMessageId: string | undefined;
        let msgText: string | undefined;
        let action: { id: string; value?: string } | undefined;
        let attachments: PlatformWebhookEvent['attachments'];
        let reaction: PlatformWebhookEvent['reaction'];
        let receipt: PlatformWebhookEvent['receipt'];
        let replyTo: PlatformWebhookEvent['replyTo'];

        if (event.message) {
            kind = event.message.is_echo ? 'echo' : 'message';
            externalMessageId = event.message.mid;
            msgText = event.message.text;
            if (event.message.quick_reply) {
                action = decodeActionPayload(event.message.quick_reply.payload);
            }
            attachments = metaAttachments(event.message);
            replyTo = metaReplyTo(event.message);
        } else if (event.postback) {
            kind = 'postback';
            externalMessageId = event.postback.mid;
            msgText = event.postback.title;
            action = decodeActionPayload(event.postback.payload);
        } else if (event.reaction) {
            kind = 'reaction';
            // The mid is the reacted message's id: reusing it as the dedupe
            // key would drop the reaction as a repeat of that message, and an
            // unreact as a repeat of the react.
            externalMessageId = `reaction:${event.reaction.mid}:${event.sender.id}:${event.reaction.action}:${event.timestamp}`;
            reaction = {
                emoji: event.reaction.emoji,
                messageId: event.reaction.mid,
                action: event.reaction.action,
            };
        } else if (event.delivery) {
            kind = 'delivery';
            receipt = metaReceipt(
                event.delivery.watermark,
                event.delivery.mids
            );
        } else if (event.read) {
            kind = 'read';
            receipt = metaReceipt(event.read.watermark);
        } else if (event.referral) {
            kind = 'referral';
            // No mid on a reopened chat: the sender and time make the
            // dedupe key, so a redelivery is still logged once. Without a
            // time there is no stable key, so the inbox drops the event.
            if (event.timestamp) {
                externalMessageId = `referral:${event.sender.id}:${event.timestamp}`;
            }
        }

        // On an echo the page is the sender and the customer the recipient.
        // Conversations are keyed by the customer everywhere else, so swap the
        // two here and every consumer resolves them the same way.
        const isEcho = kind === 'echo';
        // Matched against our own app id, not merely "some app sent this":
        // Meta Business Suite is an app too, so its echoes carry an app_id
        // while still being an operator typing by hand — exactly the messages
        // this import exists to capture.
        const appId = event.message?.app_id;

        return {
            kind,
            accountKey: pageId,
            senderId: isEcho ? event.recipient.id : event.sender.id,
            recipientId: isEcho ? event.sender.id : event.recipient.id,
            sentByUs:
                isEcho && appId !== undefined
                    ? String(appId) === this.appId
                    : undefined,
            externalMessageId,
            text: msgText,
            timestamp: new Date(event.timestamp ?? Date.now()),
            raw: event,
            action,
            attachments,
            replyTo,
            referral: metaReferral(event),
            reaction,
            receipt,
        };
    }

    // ----- fetch -----

    async fetchSenderProfile(
        account: AccountEntity,
        senderId: string
    ): Promise<PlatformUserProfile> {
        try {
            const data = await this.httpGet<MessengerUserProfile>(
                this.graphUrl(senderId),
                {
                    access_token: this.token(account),
                    fields: 'first_name,last_name,profile_pic',
                }
            );
            const name = [data.first_name, data.last_name]
                .filter(Boolean)
                .join(' ');
            return {
                id: data.id ?? senderId,
                name: name || undefined,
                avatar: data.profile_pic,
                raw: data,
            };
        } catch {
            return { id: senderId };
        }
    }

    async fetchConversations(
        account: AccountEntity,
        senderId: string
    ): Promise<PlatformConversation[]> {
        const data = await this.httpGet<{ data: { id: string }[] }>(
            this.graphUrl('me/conversations'),
            {
                access_token: this.token(account),
                platform: 'messenger',
                user_id: senderId,
            }
        );
        return (data.data ?? []).map(c => ({ id: c.id, raw: c }));
    }

    async fetchMessages(
        account: AccountEntity,
        conversationId: string
    ): Promise<PlatformMessage[]> {
        const data = await this.httpGet<{
            messages: { data: { id: string }[] };
        }>(this.graphUrl(conversationId), {
            access_token: this.token(account),
            fields: 'messages',
        });
        const ids = data.messages?.data ?? [];
        const detailed = await Promise.all(
            ids.map(m =>
                this.httpGet<{
                    id: string;
                    message: string;
                    created_time: string;
                    from: { id: string };
                }>(this.graphUrl(m.id), {
                    access_token: this.token(account),
                    fields: 'id,message,created_time,from,to',
                }).catch(err => {
                    this.logger.warn(
                        `Failed to fetch message ${m.id}: ${err.message}`
                    );
                    return null;
                })
            )
        );
        return detailed
            .filter((m): m is NonNullable<typeof m> => m !== null)
            .map(m => ({
                id: m.id,
                text: m.message,
                from: m.from.id,
                dateSent: new Date(m.created_time),
                raw: m,
            }));
    }

    async reconcile(
        account: AccountEntity,
        lookback: Date
    ): Promise<PlatformWebhookEvent[]> {
        const ids = await this.listConversationIds(
            account,
            lookback,
            RECONCILE_MAX_CONVERSATION_PAGES,
            'reconcile'
        );
        const events: PlatformWebhookEvent[] = [];
        for (const convoId of ids) {
            try {
                events.push(
                    ...(await this.fetchHistoryEvents(
                        account,
                        convoId,
                        lookback
                    ))
                );
            } catch (err) {
                this.logger.warn(
                    `reconcile: skip conversation ${convoId}: ${(err as Error).message}`
                );
            }
        }
        return events;
    }

    listHistoryConversations(
        account: AccountEntity,
        since: Date
    ): Promise<string[]> {
        return this.listConversationIds(
            account,
            since,
            HISTORY_IMPORT_MAX_CONVERSATION_PAGES,
            'history import'
        );
    }

    /** The Page's details and its latest chats, for the agent builder to learn from. */
    async readForLearning(
        account: AccountEntity,
        { since, maxChats }: ILearnReadOptions
    ): Promise<ILearnRead> {
        const profile = await this.readPageProfile(account).catch(
            (err: unknown) => {
                this.logger.warn(
                    `learn: Page details unreadable for account ${account.id}: ${(err as Error).message}`
                );
                captureCaughtError(err, {
                    tags: { feature: 'agent_learn', step: 'page_profile' },
                    extra: { accountId: account.id },
                    route: 'learn FACEBOOK_PAGE profile',
                });
                return [] as string[];
            }
        );
        const ids = (
            await this.listConversationIds(
                account,
                since,
                Math.max(1, Math.ceil(maxChats / LEARN_CONVERSATION_PAGE_SIZE)),
                'learn'
            )
        ).slice(0, maxChats);
        const chats: ILearnRead['chats'] = [];
        // One at a time: a Page's Graph rate limit is shared with live replies.
        for (const id of ids) {
            try {
                const lines = chatLinesFromEvents(
                    await this.fetchHistoryEvents(account, id, since)
                );
                if (lines.length) chats.push(lines);
            } catch (err) {
                this.logger.warn(
                    `learn: skip conversation ${id}: ${(err as Error).message}`
                );
            }
        }
        return { profile, chats };
    }

    private async readPageProfile(account: AccountEntity): Promise<string[]> {
        const page = await this.httpGet<{
            name?: string;
            category?: string;
            about?: string;
            description?: string;
            phone?: string;
            website?: string;
            emails?: string[];
            single_line_address?: string;
            hours?: Record<string, string>;
        }>(this.graphUrl('me'), {
            access_token: this.token(account),
            fields: 'name,category,about,description,phone,website,emails,single_line_address,hours',
        });
        return [
            ...profileLine('Tên Trang', page.name),
            ...profileLine('Lĩnh vực', page.category),
            ...profileLine('Giới thiệu', page.about),
            ...profileLine('Mô tả', page.description),
            ...profileLine('Số điện thoại', page.phone),
            ...profileLine('Website', page.website),
            ...profileLine('Email', page.emails),
            ...profileLine('Địa chỉ', page.single_line_address),
            ...profileLine('Giờ mở cửa', metaHoursText(page.hours)),
        ];
    }

    /**
     * One conversation's messages since `since`, oldest first, as replayable
     * events. Throws on a Graph error so the caller decides: reconcile skips
     * the conversation, the history import pauses on a rate limit.
     */
    async fetchHistoryEvents(
        account: AccountEntity,
        conversationId: string,
        since: Date
    ): Promise<PlatformWebhookEvent[]> {
        const sinceUnix = Math.floor(since.getTime() / 1000);
        const convoData = await this.httpGet<{
            participants?: { data?: { id: string; name?: string }[] };
            messages?: {
                data: {
                    id: string;
                    created_time: string;
                    from: { id: string };
                    to?: { data?: { id: string }[] };
                    message: string;
                }[];
            };
        }>(this.graphUrl(conversationId), {
            access_token: this.token(account),
            // `to` identifies the customer on page-authored messages,
            // where `from` is the page itself. `participants` names
            // the customer for imports the profile API can't resolve.
            fields: `participants,messages.since(${sinceUnix}).limit(1000){id,message,created_time,from,to}`,
        });
        const rawMsgs = convoData.messages?.data ?? [];
        const participantNames = new Map(
            (convoData.participants?.data ?? []).map(p => [p.id, p.name])
        );
        if (rawMsgs.length >= 1000) {
            this.logger.warn(
                `message list may be truncated at 1000 for conversation ${conversationId}, some messages may be missed`
            );
        }
        const events: PlatformWebhookEvent[] = [];
        for (const m of rawMsgs) {
            // A message the page sent is the other half of the thread —
            // an operator's reply, or one of ours. Emit it as an echo so
            // it is stored as outbound rather than replayed as a customer
            // turn, which would have the bot answering itself.
            const fromPage = m.from.id === account.externalId;
            const customerId = fromPage
                ? m.to?.data?.find(t => t.id !== account.externalId)?.id
                : m.from.id;
            // No identifiable counterpart (a thread with the page alone,
            // or `to` missing) leaves nothing to key a conversation on.
            if (!customerId) continue;

            events.push({
                kind: fromPage ? 'echo' : 'message',
                accountKey: account.externalId,
                senderId: customerId,
                senderName: participantNames.get(customerId),
                recipientId: account.externalId,
                externalMessageId: m.id,
                text: m.message,
                timestamp: new Date(m.created_time),
                raw: m,
            });
        }
        // Graph lists newest first; replay in the order it was said.
        return events.sort(
            (a, b) => a.timestamp.getTime() - b.timestamp.getTime()
        );
    }

    private async listConversationIds(
        account: AccountEntity,
        since: Date,
        maxPages: number,
        context: string
    ): Promise<string[]> {
        const sinceUnix = Math.floor(since.getTime() / 1000);
        const conversationIds: string[] = [];
        let after: string | undefined;
        let pagesFetched = 0;

        do {
            const params: Record<string, string> = {
                access_token: this.token(account),
                platform: 'messenger',
                fields: 'id',
                limit: '25',
                since: sinceUnix.toString(),
            };
            if (after) params.after = after;

            const page = await this.httpGet<{
                data: { id: string }[];
                paging?: { cursors?: { after?: string }; next?: string };
            }>(this.graphUrl('me/conversations'), params);

            conversationIds.push(...(page.data ?? []).map(c => c.id));
            after = page.paging?.next ? page.paging.cursors?.after : undefined;
            pagesFetched++;
        } while (after && pagesFetched < maxPages);

        if (after) {
            this.logger.warn(
                `${context}: conversation list capped at ${maxPages} pages for account ${account.id}`
            );
        }
        return conversationIds;
    }

    // ----- outbound hooks -----

    protected async doTyping(
        account: AccountEntity,
        senderId: string,
        on: boolean
    ): Promise<void> {
        await this.sendAction(
            account,
            senderId,
            on ? 'typing_on' : 'typing_off'
        );
    }

    protected async doMarkRead(
        account: AccountEntity,
        senderId: string
    ): Promise<void> {
        await this.sendAction(account, senderId, 'mark_seen');
    }

    protected async doSend(
        account: AccountEntity,
        senderId: string,
        msg: OutboundMessage
    ): Promise<{ externalId: string }> {
        const message = this.renderMessage(msg);
        const result = await this.httpPost<MessengerSendApiResponse>(
            this.graphUrl('me/messages'),
            {
                recipient: { id: senderId },
                message,
                messaging_type: 'RESPONSE',
                ...(msg.replyToExternalId && {
                    reply_to: { mid: msg.replyToExternalId },
                }),
            },
            { access_token: this.token(account) }
        );
        return { externalId: result.message_id };
    }

    protected async doReact(
        account: AccountEntity,
        senderId: string,
        externalId: string,
        emoji: string,
        action: 'react' | 'unreact'
    ): Promise<void> {
        await this.httpPost(
            this.graphUrl('me/messages'),
            {
                recipient: { id: senderId },
                sender_action: action === 'unreact' ? 'unreact' : 'react',
                payload:
                    action === 'unreact'
                        ? { message_id: externalId }
                        : { message_id: externalId, reaction: emoji },
            },
            { access_token: this.token(account) }
        );
    }

    private renderMessage(msg: OutboundMessage): Record<string, unknown> {
        const c = msg.content;
        let message: Record<string, unknown>;

        if (c.kind === 'text') {
            message = { text: this.truncate(c.text) };
        } else if (c.kind === 'media') {
            message = {
                attachment: {
                    type: c.mediaType === 'file' ? 'file' : c.mediaType,
                    payload: { url: c.url, is_reusable: false },
                },
            };
        } else if (isTextCard(c.card)) {
            // Text with buttons → button template, which keeps 640 characters
            // where a generic template keeps 80.
            message = {
                attachment: {
                    type: 'template',
                    payload: {
                        template_type: 'button',
                        text: this.truncateGraphemes(
                            c.card.body ?? '',
                            BUTTON_TEMPLATE_TEXT_LIMIT
                        ),
                        buttons: c.card.buttons!.map(b => this.renderButton(b)),
                    },
                },
            };
        } else {
            // card → generic template
            const card = c.card;
            const el: Record<string, unknown> = {
                title: card.title ?? card.body ?? ' ',
                subtitle: card.subtitle ?? card.body,
                image_url: card.imageUrl,
            };
            if (card.buttons?.length) {
                el.buttons = card.buttons.map(b => this.renderButton(b));
            }
            message = {
                attachment: {
                    type: 'template',
                    payload: {
                        template_type: 'generic',
                        elements: [el],
                    },
                },
            };
        }

        if (msg.quickReplies?.length) {
            message.quick_replies = msg.quickReplies.slice(0, 13).map(q => ({
                content_type: 'text',
                title: q.label,
                payload: encodeActionPayload(q.id, q.value),
            }));
        }

        return message;
    }

    private renderButton(b: Button): Record<string, unknown> {
        return b.kind === 'link'
            ? { type: 'web_url', title: b.label, url: b.url }
            : {
                  type: 'postback',
                  title: b.label,
                  payload: encodeActionPayload(b.id, b.value),
              };
    }

    private truncate(t: string): string {
        const s = this.truncateGraphemes(t, MESSAGE_LIMIT);
        if (!s.trim()) {
            throw new UnprocessableEntityException({
                message: 'platform.error.emptyMessage',
                statusCode: 422,
            });
        }
        return s;
    }

    // ----- private helpers -----

    private async sendAction(
        account: AccountEntity,
        recipientId: string,
        action: 'typing_on' | 'typing_off' | 'mark_seen'
    ): Promise<void> {
        try {
            await this.httpPost(
                this.graphUrl('me/messages'),
                {
                    recipient: { id: recipientId },
                    sender_action: action,
                },
                { access_token: this.token(account) }
            );
        } catch (error) {
            this.logger.warn(
                `Messenger action ${action} failed for ${recipientId}: ${error?.message ?? error}`
            );
        }
    }

    private async httpGet<T>(
        url: string,
        params: Record<string, string>
    ): Promise<T> {
        try {
            const response = await this.httpService.axiosRef.get<T>(url, {
                params,
            });
            return response.data;
        } catch (error) {
            this.rethrowPlatformError(error, `Messenger GET ${url}`);
        }
    }

    private async httpPost<T>(
        url: string,
        body: Record<string, unknown>,
        params: Record<string, string>
    ): Promise<T> {
        try {
            const response = await this.httpService.axiosRef.post<T>(
                url,
                body,
                {
                    params,
                }
            );
            return response.data;
        } catch (error) {
            this.rethrowPlatformError(error, `Messenger POST ${url}`);
        }
    }
}
