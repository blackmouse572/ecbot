import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { AccountService } from '@app/modules/account/services/account.service';
import { MESSAGE_MEDIA_MAX_BYTES } from '@app/modules/conversation/constants/message-media.constant';
import { HttpService } from '@nestjs/axios';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
    Inject,
    Injectable,
    UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cache } from 'cache-manager';
import { randomUUID } from 'crypto';
import {
    AdapterCapabilities,
    MediaContent,
    MediaLimits,
    OutboundMessage,
} from '../../interfaces/message-model';
import {
    PlatformAttachment,
    PlatformOAuthCapability,
    PlatformOAuthTokens,
    PlatformOwnerProfile,
    PlatformUserProfile,
    PlatformWebhookEvent,
} from '../../interfaces/platform-adapter.interface';
import { splitReply } from '../../utils/split-reply.util';
import { PlatformAdapter } from '../platform-adapter.base';
import { parseWechatXml } from './wechat-xml.util';
import {
    WECHAT_CREDENTIAL_CODES,
    WECHAT_IP_NOT_WHITELISTED_CODES,
    WECHAT_STALE_TOKEN_CODES,
    WECHAT_WINDOW_CLOSED_CODES,
    WechatApiResponse,
    WechatMediaUploadResponse,
    WechatTokenResponse,
} from './wechat.types';

/** A text message holds 2048 bytes of UTF-8 (a Chinese character is 3). */
const MESSAGE_BYTE_LIMIT = 2048;
/** What the model is told: 600 Chinese characters fit in 1800 bytes. */
const MESSAGE_LIMIT = 600;
/** Each customer message allows 5 replies; a reply uses at most 3. */
const MAX_REPLY_PARTS = 3;
/** Refetch a token 5 minutes before WeChat expires it. */
const TOKEN_EARLY_SECONDS = 300;
const TOKEN_KEY_PREFIX = 'wechat-token';

const byteWeight = (g: string) => Buffer.byteLength(g, 'utf8');

/**
 * WeChat Official Account (Service Account) in safe mode.
 *
 * Inbound arrives on `/webhooks/wechat/:appId` (WechatWebhookPublicController),
 * which checks the account's own Token and opens the AES-sealed body before
 * `parse` reads it. Replies go out through the customer service message API,
 * open for 48 hours after the customer's last message, 5 replies each.
 * The API only answers calls from the IPs the shop whitelisted.
 */
@Injectable()
export class WechatPlatformAdapter extends PlatformAdapter {
    static readonly MEDIA_LIMITS: MediaLimits = {
        image: {
            maxBytes: MESSAGE_MEDIA_MAX_BYTES,
            types: ['image/jpeg', 'image/png', 'image/gif'],
        },
    };

    readonly type = ENUM_ACCOUNT_TYPE.WECHAT_OA;
    readonly capabilities: AdapterCapabilities = {
        reply: {
            audience: 'private',
            maxChars: MESSAGE_LIMIT,
            chainedParts: MAX_REPLY_PARTS,
        },
        cards: false,
        buttons: false,
        quickReplies: false,
        media: true,
        editMessage: false,
        deleteMessage: false,
        reactions: { inbound: false, outbound: false },
        typing: false,
        markRead: false,
        freeMessageWindowHours: 48,
        mediaLimits: WechatPlatformAdapter.MEDIA_LIMITS,
        uploads: WechatPlatformAdapter.MEDIA_LIMITS,
    };

    private readonly apiUrl: string;

    constructor(
        config: ConfigService,
        private readonly httpService: HttpService,
        private readonly accountService: AccountService,
        @Inject(CACHE_MANAGER) private readonly cache: Cache
    ) {
        super();
        this.apiUrl =
            config.get<string>('wechat.apiUrl') || 'https://api.weixin.qq.com';
    }

    // ─── oauth ───────────────────────────────────────────────────────────────

    readonly oauth: PlatformOAuthCapability = {
        exchangeCode: async (): Promise<PlatformOAuthTokens> => ({
            accessToken: '',
        }),
        refresh: async (account): Promise<PlatformOAuthTokens> => ({
            accessToken: await this.token(account),
        }),
        getOwnerProfile: async (account): Promise<PlatformOwnerProfile> => ({
            id: account.externalId,
            name: account.name,
        }),
    };

    // ─── inbound ─────────────────────────────────────────────────────────────

    verifyChallenge(_req: Request): Response | null {
        return null;
    }

    /** False on purpose: the shared `/webhooks/:platform` route cannot tell
     *  which account's Token to check. WeChat posts to its own route. */
    verifySignature(): boolean {
        return false;
    }

    /** Reads an opened (decrypted) callback. `accountKey` is set by the
     *  route, which knows the app id from its URL. */
    parse(xml: string): PlatformWebhookEvent[] {
        const f = parseWechatXml(xml);
        if (!f.MsgType || !f.FromUserName) return [];
        const base = {
            accountKey: '',
            senderId: f.FromUserName,
            recipientId: f.ToUserName ?? '',
            timestamp: new Date(Number(f.CreateTime) * 1000 || Date.now()),
            raw: f,
        };

        if (f.MsgType === 'event') {
            const event = f.Event?.toLowerCase();
            // Events carry no MsgId: key them by who, what and when.
            const key = `${f.FromUserName}:${event}:${f.CreateTime}`;
            const kind =
                event === 'subscribe'
                    ? 'follow'
                    : event === 'unsubscribe'
                      ? 'unfollow'
                      : 'unknown';
            return [{ ...base, kind, externalMessageId: key, dedupeKey: key }];
        }

        return [
            {
                ...base,
                kind: 'message',
                externalMessageId: f.MsgId,
                text: f.Content ?? f.Recognition ?? undefined,
                attachments: this.attachments(f),
            },
        ];
    }

    private attachments(
        f: Record<string, string>
    ): PlatformAttachment[] | undefined {
        switch (f.MsgType) {
            case 'image':
                return [{ type: 'image', url: f.PicUrl, raw: f }];
            case 'voice':
                return [{ type: 'audio', raw: f }];
            case 'video':
            case 'shortvideo':
                return [{ type: 'video', raw: f }];
            case 'location':
                return [{ type: 'location', raw: f }];
            case 'link':
                return [{ type: 'share', url: f.Url, raw: f }];
            default:
                return undefined;
        }
    }

    // ─── fetch ───────────────────────────────────────────────────────────────

    /** WeChat stopped giving Official Accounts a follower's name or photo
     *  (2021), so there is nothing to look up. */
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
        const c = msg.content;
        if (c.kind === 'media' && c.mediaType === 'image') {
            const mediaId = await this.uploadImage(account, c);
            await this.send(account, {
                touser: senderId,
                msgtype: 'image',
                image: { media_id: mediaId },
            });
            // The photo used one of the reply's messages.
            const captions = splitReply(
                c.caption ?? '',
                MESSAGE_BYTE_LIMIT,
                MAX_REPLY_PARTS - 1,
                byteWeight
            );
            for (const part of captions)
                await this.sendText(account, senderId, part);
            return { externalId: `wechat:${randomUUID()}` };
        }

        // Cards and files never reach here as such (degrade()): the reply
        // arrives whole (`chainedParts`) and goes out in at most 3 parts.
        const text =
            c.kind === 'text' ? c.text : (msg.fallbackText ?? '').trim();
        const parts = splitReply(
            text,
            MESSAGE_BYTE_LIMIT,
            MAX_REPLY_PARTS,
            byteWeight
        );
        if (!parts.length) {
            throw new UnprocessableEntityException({
                message: 'platform.error.emptyMessage',
                statusCode: 422,
            });
        }
        for (const part of parts) await this.sendText(account, senderId, part);
        return { externalId: `wechat:${randomUUID()}` };
    }

    private sendText(
        account: AccountEntity,
        senderId: string,
        content: string
    ): Promise<void> {
        return this.send(account, {
            touser: senderId,
            msgtype: 'text',
            text: { content },
        });
    }

    private async send(
        account: AccountEntity,
        body: Record<string, unknown>
    ): Promise<void> {
        await this.call<WechatApiResponse>(account, token =>
            this.httpService.axiosRef.post(
                `${this.apiUrl}/cgi-bin/message/custom/send?access_token=${token}`,
                body
            )
        );
    }

    private async uploadImage(
        account: AccountEntity,
        media: MediaContent
    ): Promise<string> {
        const file = await this.httpService.axiosRef.get<ArrayBuffer>(
            media.url,
            {
                responseType: 'arraybuffer',
                maxContentLength: MESSAGE_MEDIA_MAX_BYTES,
            }
        );
        const mime =
            media.mimeType ??
            String(file.headers?.['content-type'] ?? 'image/jpeg');
        const ext = mime.split('/')[1] ?? 'jpg';
        const res = await this.call<WechatMediaUploadResponse>(
            account,
            token => {
                const form = new FormData();
                form.append(
                    'media',
                    new Blob([Buffer.from(file.data)], { type: mime }),
                    `image.${ext}`
                );
                return this.httpService.axiosRef.post(
                    `${this.apiUrl}/cgi-bin/media/upload?access_token=${token}&type=image`,
                    form
                );
            }
        );
        if (!res.media_id) this.fail(res);
        return res.media_id!;
    }

    /** Runs one API call with the account's token; on a stale token,
     *  fetches a fresh one and tries once more. */
    private async call<T extends WechatApiResponse>(
        account: AccountEntity,
        request: (token: string) => Promise<{ data: T }>
    ): Promise<T> {
        let res = (await request(await this.token(account))).data;
        if (res.errcode && WECHAT_STALE_TOKEN_CODES.has(res.errcode)) {
            res = (await request(await this.token(account, true))).data;
        }
        if (res.errcode) this.fail(res);
        return res;
    }

    private fail(res: WechatApiResponse): never {
        const code = res.errcode ?? 0;
        throw new UnprocessableEntityException({
            message: WECHAT_WINDOW_CLOSED_CODES.has(code)
                ? 'wechat.error.windowClosed'
                : WECHAT_IP_NOT_WHITELISTED_CODES.has(code)
                  ? 'wechat.error.ipNotWhitelisted'
                  : WECHAT_CREDENTIAL_CODES.has(code)
                    ? 'wechat.error.credentials'
                    : 'wechat.error.apiError',
            description: `${res.errcode}: ${res.errmsg}`,
        });
    }

    /**
     * The account's access token, from cache while it is good. The stable
     * token endpoint does not cut off a token another caller still holds;
     * `force` asks for a new one when WeChat called ours stale.
     */
    async token(account: AccountEntity, force = false): Promise<string> {
        const key = `${TOKEN_KEY_PREFIX}:${account.externalId}`;
        if (!force) {
            const cached = await this.cache.get<string>(key);
            if (cached) return cached;
        }
        const res = await this.httpService.axiosRef.post<WechatTokenResponse>(
            `${this.apiUrl}/cgi-bin/stable_token`,
            {
                grant_type: 'client_credential',
                appid: account.externalId,
                secret: this.accountService.decryptToken(account.accessToken),
                force_refresh: force,
            }
        );
        const { access_token: token, expires_in: ttl } = res.data;
        if (!token) this.fail(res.data);
        await this.cache.set(
            key,
            token,
            Math.max((ttl ?? 7200) - TOKEN_EARLY_SECONDS, 60) * 1000
        );
        return token!;
    }
}
