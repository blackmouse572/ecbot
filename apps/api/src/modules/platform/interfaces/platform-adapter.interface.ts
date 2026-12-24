import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';

export interface PlatformOAuthTokens {
    accessToken: string;
    refreshToken?: string;
    expiresAt?: Date;
}

export interface PlatformOwnerProfile {
    id: string;
    name: string;
    avatar?: string;
    link?: string;
}

export interface PlatformUserProfile {
    id: string;
    name?: string;
    avatar?: string;
    raw?: unknown;
}

export interface PlatformConversation {
    id: string;
    raw?: unknown;
}

export interface PlatformMessage {
    id: string;
    text: string;
    from: string;
    dateSent: Date;
    raw?: unknown;
}

export type PlatformWebhookEventKind =
    | 'message'
    | 'echo'
    | 'postback'
    | 'reaction'
    | 'delivery'
    | 'read'
    | 'referral'
    // Zalo OA: the customer followed or unfollowed the OA (no message).
    | 'follow'
    | 'unfollow'
    // Telegram: the bot's rights in a channel changed (where it posts Bài đăng).
    | 'channel_admin'
    | 'unknown';

export interface PlatformAttachment {
    /** `story`: a story the customer replied to or mentioned the account in.
     *  `share`: a post or reel the customer shared. */
    type:
        | 'image'
        | 'video'
        | 'file'
        | 'location'
        | 'sticker'
        | 'audio'
        | 'story'
        | 'share';
    url?: string;
    /** Sticker only: the emoji the platform pairs with it, when it sends one. */
    emoji?: string;
    raw?: unknown;
}

/** What an inbound message answers: an earlier message the customer quoted,
 *  the account's story (its image comes as a `story` attachment), or the
 *  public post a comment sits under (`externalMessageId` is the post or
 *  comment it answers, `rootExternalId` the thread's first post). */
export type PlatformReplyTo =
    | { kind: 'message'; externalMessageId: string }
    | { kind: 'story' }
    | { kind: 'post'; externalMessageId: string; rootExternalId?: string };

/** A public post as `fetchPost` reads it. */
export interface PlatformPost {
    /** The author's username, without the @. */
    author?: string;
    text?: string;
    url?: string;
    /** The post or comment this one answers; none on a thread's first post. */
    parentId?: string;
}

/** A delivery or read receipt: a watermark time, the receipted message ids, or both. */
export interface PlatformReceipt {
    at?: Date;
    externalMessageIds?: string[];
}

/** How the customer came in: a link's code, or a click-to-chat ad. */
export interface PlatformReferral {
    /** The tracked link code (m.me / ig.me `ref`, Telegram start payload, ...). */
    code?: string;
    /** Any other `ref` or start payload, as sent: shown as a plain label. */
    ref?: string;
    source: 'link' | 'ad' | 'post';
    adId?: string;
    /** What the ad showed, when the platform says. */
    ad?: PlatformAdContext;
    /** The shop's post the customer tapped through from (WhatsApp `post`). */
    post?: { id: string; title?: string; url?: string };
}

/** A click-to-chat ad as the platform describes it on the first message
 *  (Meta `ads_context_data`, WhatsApp `referral`). */
export interface PlatformAdContext {
    title?: string;
    photoUrl?: string;
    videoUrl?: string;
    /** The post the ad promotes. */
    postId?: string;
    /** The catalog product the ad shows. */
    productId?: string;
    /** WhatsApp: the ad or post link. */
    url?: string;
}

export interface PlatformWebhookEvent {
    kind: PlatformWebhookEventKind;
    accountKey: string; // page id / oa id / shop id — the account.externalId
    /**
     * The customer this conversation is with — always, including on 'echo',
     * where the platform payload has the customer as the recipient because
     * the page is the one sending. Adapters normalise so every consumer can
     * resolve the conversation the same way.
     */
    senderId: string;
    recipientId: string;
    /**
     * Display name the platform ships inside the webhook itself. Used when
     * `fetchSenderProfile` cannot supply one (WhatsApp has no profile lookup).
     */
    senderName?: string;
    /**
     * 'echo' only: the message came from *our* app's send API, so we already
     * persisted it at send time and must not store it twice. Deliberately not
     * "some app sent this" — the platform's own tools (Meta Business Suite)
     * are apps too, and a human typing there is precisely what this import is
     * for.
     */
    sentByUs?: boolean;
    /**
     * History re-emitted by the reconciliation sweep, not a live webhook. It
     * is stored (and may refresh the customer's identity) but never answered:
     * by the time it is replayed it can be outside the platform's reply
     * window, and a reply would only fail after spending tokens (ADR-0009).
     */
    replayed?: boolean;
    /**
     * The platform gave no way to answer this message (KakaoTalk sent no
     * callback, and it has no push). Stored for staff, but no reply is
     * generated: it could only fail after spending tokens.
     */
    unanswerable?: boolean;
    externalMessageId?: string;
    text?: string;
    timestamp: Date;
    raw: unknown;
    // structured inbound extras (optional — parsers fill when present)
    action?: { id: string; value?: string };
    attachments?: PlatformAttachment[];
    replyTo?: PlatformReplyTo;
    /** On a 'referral' event, or on the message or postback that opened the chat. */
    referral?: PlatformReferral;
    /**
     * Dedupe key when `externalMessageId` is not unique on its platform
     * (Telegram numbers messages per chat). Defaults to `externalMessageId`.
     */
    dedupeKey?: string;
    reaction?: {
        emoji: string;
        messageId: string;
        action: 'react' | 'unreact';
    };
    /**
     * On a 'delivery' or 'read' event: how far the customer got. Meta sends a
     * watermark time (everything sent before it), WhatsApp, Instagram and Zalo
     * name the messages. Either may be missing.
     */
    receipt?: PlatformReceipt;
    /** On a 'channel_admin' event: the channel and whether the bot can post in it. */
    channel?: PlatformChannelChange;
}

export interface PlatformChannelChange {
    id: string;
    title?: string;
    /** A public channel's @username. */
    username?: string;
    canPost: boolean;
}

export interface PlatformOAuthCapability {
    exchangeCode(
        code: string,
        redirectUri?: string
    ): Promise<PlatformOAuthTokens>;
    refresh(account: AccountEntity): Promise<PlatformOAuthTokens>;
    getOwnerProfile(account: AccountEntity): Promise<PlatformOwnerProfile>;
}

export const PLATFORM_ADAPTER = Symbol('PLATFORM_ADAPTER');

/** Runs one platform send: resends what is safe to resend, tracks channel health. */
export interface ISendGuard {
    /** `recordSuccess: false` when the adapter confirms delivery later through `report`. */
    run<T>(
        account: AccountEntity,
        send: () => Promise<T>,
        recordSuccess?: boolean
    ): Promise<T>;
    /** A delivery outcome learned after the send returned; no `error` means delivered. */
    report(account: AccountEntity, error?: unknown): Promise<void>;
}
