export type TextContent = { kind: 'text'; text: string };
export type CardContent = { kind: 'card'; card: Card };
export type MediaContent = {
    kind: 'media';
    url: string;
    mediaType: 'image' | 'video' | 'file';
    caption?: string;
    /** File only: the name the customer sees on it. */
    name?: string;
    /** Bytes and MIME type when known, for channel limits (`mediaLimits`). */
    size?: number;
    mimeType?: string;
};

export interface Card {
    title?: string;
    subtitle?: string;
    imageUrl?: string;
    body?: string;
    buttons?: Button[];
}

export type Button =
    | { kind: 'postback'; id: string; label: string; value?: string }
    | { kind: 'link'; label: string; url: string };

export interface QuickReply {
    id: string;
    label: string;
    value?: string;
}

export interface OutboundMessage {
    content: TextContent | CardContent | MediaContent;
    quickReplies?: QuickReply[];
    fallbackText: string;
    /** The platform id of the message this one quotes, on channels that can. */
    replyToExternalId?: string;
}

export interface AdapterCapabilities {
    cards: boolean;
    buttons: boolean;
    quickReplies: boolean;
    media: boolean;
    editMessage: boolean;
    deleteMessage: boolean;
    /**
     * `unreact: false`: Operators can react on the Account but can't take a
     * reaction back (Zalo). Left out, an Account that reacts can unreact.
     */
    reactions: { inbound: boolean; outbound: boolean; unreact?: boolean };
    typing: boolean;
    /**
     * How often to re-send the typing indicator while a reply generates, when
     * the platform expires it sooner than MESSAGE_TYPING_REFRESH_MS allows.
     */
    typingRefreshMs?: number;
    markRead: boolean;
    /** Can quote a given earlier message when sending (`replyToExternalId`). */
    replyTo?: boolean;
    /**
     * The largest size and the types the channel takes, per media kind.
     * When set, degrade() sends anything else (a kind left out, or a size or
     * type it does not know) as its link, so a send never fails on a limit.
     */
    mediaLimits?: MediaLimits;
    /**
     * What an operator may attach from the inbox reply box, per kind. The
     * app and the upload endpoint check it before anything is stored, so a
     * send never fails on a limit. Left out, the inbox sends text only.
     */
    uploads?: MediaLimits;
    /**
     * Hours after a customer's last message that the shop may still message
     * them for free (offers, follow-ups). Null means no limit (Telegram, once
     * they pressed Start). Left out, the channel has no free route for offers.
     */
    freeMessageWindowHours?: number | null;
    /**
     * How a bot reply reaches the customer. Required, so every channel
     * decides it: apps/ai tells the model each turn (the `<channel>` note)
     * so it writes to fit, and delivery sends the reply in this shape.
     */
    reply: ReplyShape;
}

export interface ReplyShape {
    /** `public`: anyone can read the reply (a Threads comment). */
    audience: 'public' | 'private';
    /**
     * The characters one message safely holds, as the model is told. Keep it
     * under the platform's real cap where that counts bytes (Instagram).
     * Null: no practical limit (our own widget and API channel).
     */
    maxChars: number | null;
    /**
     * Left out: every paragraph goes as its own message. Set: the reply goes
     * to `doSend` whole, which posts it as at most this many parts, each
     * replying to the one before (Threads). The model is told the cap.
     */
    chainedParts?: number;
    /**
     * Set: the whole turn goes to `doSend` as one message, text before and
     * after tool calls joined and photos or files as links, because the
     * channel answers a customer message only once (a KakaoTalk skill
     * callback). Delivery waits for the full reply.
     */
    singleMessage?: boolean;
}

export type MediaLimits = Partial<
    Record<MediaContent['mediaType'], { maxBytes: number; types: string[] }>
>;

export function text(s: string): OutboundMessage {
    return { content: { kind: 'text', text: s }, fallbackText: s };
}

/** An image or file the reply sends (an apps/ai `file` part). */
export interface ReplyMedia {
    url: string;
    kind: 'image' | 'file';
    /** File only: its name, e.g. "Menu Mộc Đà Nẵng.pdf". */
    name?: string;
    /** Bytes and MIME type, when apps/ai knows them. */
    size?: number;
    mimeType?: string;
}

function media(m: ReplyMedia): OutboundMessage {
    const known = {
        ...(m.size !== undefined && { size: m.size }),
        ...(m.mimeType && { mimeType: m.mimeType }),
    };
    if (m.kind === 'image') {
        return {
            content: {
                kind: 'media',
                url: m.url,
                mediaType: 'image',
                ...known,
            },
            fallbackText: m.url,
        };
    }
    return {
        content: {
            kind: 'media',
            url: m.url,
            mediaType: 'file',
            name: m.name,
            ...known,
        },
        // A channel that cannot send files gets the link, under its name.
        fallbackText: m.name ? `${m.name}\n${m.url}` : m.url,
    };
}

/** One reply segment: its text, and the media that arrived while it was
 *  open. */
export interface ReplySegment {
    text: string;
    media: ReplyMedia[];
}

/** A segment's platform messages: its text, then each image or file.
 *  Markdown in the text is not read: apps/ai already turned allowed images
 *  into file parts. */
export function segmentMessages(segment: ReplySegment): OutboundMessage[] {
    const rest = segment.text.trim();
    return [...(rest ? [text(rest)] : []), ...segment.media.map(media)];
}

// Round-trip a button/quick-reply id+value through a platform payload string.
export function encodeActionPayload(id: string, value?: string): string {
    return JSON.stringify({ id, value });
}

export function decodeActionPayload(payload: string): {
    id: string;
    value?: string;
} {
    try {
        const parsed = JSON.parse(payload);
        if (parsed && typeof parsed.id === 'string') {
            return { id: parsed.id, value: parsed.value };
        }
    } catch {
        // not our JSON envelope — treat the raw string as the action id
    }
    return { id: payload };
}

/** A card that is only text and buttons: Meta sends it as a button template. */
export function isTextCard(card: Card): boolean {
    return (
        !!card.body &&
        !!card.buttons?.length &&
        !card.title &&
        !card.subtitle &&
        !card.imageUrl
    );
}
