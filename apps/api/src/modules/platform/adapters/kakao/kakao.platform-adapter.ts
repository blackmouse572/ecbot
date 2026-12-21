import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { HttpService } from '@nestjs/axios';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
    Inject,
    Injectable,
    UnprocessableEntityException,
} from '@nestjs/common';
import { Cache } from 'cache-manager';
import { createHash, randomUUID } from 'crypto';
import {
    AdapterCapabilities,
    OutboundMessage,
} from '../../interfaces/message-model';
import {
    PlatformOAuthCapability,
    PlatformOAuthTokens,
    PlatformOwnerProfile,
    PlatformUserProfile,
    PlatformWebhookEvent,
} from '../../interfaces/platform-adapter.interface';
import { splitReply } from '../../utils/split-reply.util';
import { PlatformAdapter } from '../platform-adapter.base';
import { KakaoCallbackResponse, KakaoSkillRequest } from './kakao.types';

/** A simpleText bubble holds 1000 characters. */
const MESSAGE_LIMIT = 1000;
/** A skill answer holds up to 3 outputs. */
const MAX_REPLY_PARTS = 3;
/** Kakao keeps a callback 5 minutes; stop offering it a little before. */
const CALLBACK_TTL_MS = 290_000;
const CALLBACK_KEY_PREFIX = 'kakao-callback';

/**
 * KakaoTalk Channel through a Kakao chatbot (Kakao i Open Builder) skill.
 *
 * Kakao has no push API for a channel's chats: a skill call answers one
 * customer message, once, through its `callbackUrl` within 5 minutes. The
 * skill route (KakaoSkillPublicController) answers "use callback" at once
 * and holds the callback here; `doSend` spends it. So the whole bot reply
 * goes as one answer (`singleMessage`), an operator can reply only while a
 * callback is still open, and offers and follow-ups have no route.
 */
@Injectable()
export class KakaoPlatformAdapter extends PlatformAdapter {
    readonly type = ENUM_ACCOUNT_TYPE.KAKAO_CHANNEL;
    readonly capabilities: AdapterCapabilities = {
        reply: {
            audience: 'private',
            maxChars: MESSAGE_LIMIT,
            chainedParts: MAX_REPLY_PARTS,
            singleMessage: true,
        },
        cards: false,
        buttons: false,
        quickReplies: false,
        // Photos the bot sends go as links in the one answer.
        media: false,
        editMessage: false,
        deleteMessage: false,
        reactions: { inbound: false, outbound: false },
        typing: false,
        markRead: false,
    };

    constructor(
        private readonly httpService: HttpService,
        @Inject(CACHE_MANAGER) private readonly cache: Cache
    ) {
        super();
    }

    readonly oauth: PlatformOAuthCapability = {
        exchangeCode: async (): Promise<PlatformOAuthTokens> => ({
            accessToken: '',
        }),
        refresh: async (): Promise<PlatformOAuthTokens> => ({
            accessToken: '',
        }),
        getOwnerProfile: async (account): Promise<PlatformOwnerProfile> => ({
            id: account.externalId,
            name: account.name,
            link: account.link,
        }),
    };

    // ─── inbound ─────────────────────────────────────────────────────────────

    verifyChallenge(_req: Request): Response | null {
        return null;
    }

    /** False on purpose: the shared `/webhooks/:platform` route has no skill
     *  secret to check. Kakao calls the account's own skill URL. */
    verifySignature(): boolean {
        return false;
    }

    /** A skill call's message. `accountKey` is set by the skill route. */
    parse(rawBody: string): PlatformWebhookEvent[] {
        const req = readSkillRequest(rawBody);
        const user = req?.userRequest?.user?.id;
        const text = req?.userRequest?.utterance;
        if (!user || text === undefined) return [];
        const callbackUrl = req.userRequest?.callbackUrl;
        // No message id in a skill call; each one has its own callback.
        const key = callbackUrl
            ? `cb:${createHash('sha256').update(callbackUrl).digest('hex').slice(0, 32)}`
            : `kakao:${randomUUID()}`;
        const { callbackUrl: _secret, ...userRequest } = req.userRequest!;
        return [
            {
                kind: 'message',
                accountKey: '',
                senderId: user,
                recipientId: req.bot?.id ?? '',
                externalMessageId: key,
                dedupeKey: key,
                text,
                timestamp: new Date(),
                raw: { userRequest, bot: req.bot },
            },
        ];
    }

    /** The call's callback URL, only when it is Kakao's own https host. */
    static callbackUrl(rawBody: string): string | undefined {
        const url = KakaoPlatformAdapter.requestedCallbackUrl(rawBody);
        if (!url) return undefined;
        try {
            const { protocol, hostname } = new URL(url);
            const kakao =
                hostname === 'kakao.com' || hostname.endsWith('.kakao.com');
            return protocol === 'https:' && kakao ? url : undefined;
        } catch {
            return undefined;
        }
    }

    /** The callback the request carries, before any check: absent when the
     *  block has Callback off. */
    static requestedCallbackUrl(rawBody: string): string | undefined {
        return readSkillRequest(rawBody)?.userRequest?.callbackUrl || undefined;
    }

    /** Keeps the newest open callback for this customer. A burst of
     *  messages is answered once, through the last one. */
    async holdCallback(
        account: AccountEntity,
        senderId: string,
        url: string
    ): Promise<void> {
        await this.cache.set(
            this.callbackKey(account, senderId),
            url,
            CALLBACK_TTL_MS
        );
    }

    // ─── fetch ───────────────────────────────────────────────────────────────

    /** A skill call names the customer by a per-bot key only. */
    async fetchSenderProfile(
        _account: AccountEntity,
        senderId: string
    ): Promise<PlatformUserProfile> {
        return { id: senderId };
    }

    // ─── outbound ────────────────────────────────────────────────────────────

    protected async doSend(
        account: AccountEntity,
        senderId: string,
        msg: OutboundMessage
    ): Promise<{ externalId: string }> {
        const key = this.callbackKey(account, senderId);
        const url = await this.cache.get<string>(key);
        if (!url) {
            throw new UnprocessableEntityException({
                message: 'kakao.error.replyWindowClosed',
                statusCode: 422,
            });
        }
        // One use: drop it before the call, so a retry never spends it twice.
        await this.cache.del(key);

        const c = msg.content;
        const parts = splitReply(
            c.kind === 'text' ? c.text : msg.fallbackText,
            MESSAGE_LIMIT,
            MAX_REPLY_PARTS
        );
        if (!parts.length) {
            throw new UnprocessableEntityException({
                message: 'platform.error.emptyMessage',
                statusCode: 422,
            });
        }

        let res: KakaoCallbackResponse;
        try {
            res = (
                await this.httpService.axiosRef.post<KakaoCallbackResponse>(
                    url,
                    {
                        version: '2.0',
                        template: {
                            outputs: parts.map(text => ({
                                simpleText: { text },
                            })),
                        },
                    }
                )
            ).data;
        } catch (error) {
            this.rethrowPlatformError(error, 'Kakao callback');
        }
        // Kakao answers FAIL for a callback it no longer accepts (spent or
        // past 5 minutes): about this customer, not the channel.
        if (res?.status !== 'SUCCESS') {
            throw new UnprocessableEntityException({
                message: 'kakao.error.replyWindowClosed',
                description: `${res?.status}: ${res?.message}`,
            });
        }
        return { externalId: res.taskId ?? `kakao:${randomUUID()}` };
    }

    private callbackKey(account: AccountEntity, senderId: string): string {
        return `${CALLBACK_KEY_PREFIX}:${account.id}:${senderId}`;
    }
}

function readSkillRequest(rawBody: string): KakaoSkillRequest | undefined {
    try {
        const body = JSON.parse(rawBody);
        return body && typeof body === 'object' ? body : undefined;
    } catch {
        return undefined;
    }
}
