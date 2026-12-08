/** Downloaded media bytes, ready to store. */
export interface IMessageMedia {
    data: Buffer;
    mime: string;
}

/**
 * A stored message attachment. Customer images, stickers and stories carry a private S3 `key`
 * (resolved to a short-lived URL on read); bot images carry their public `url`.
 * `description` is what the AI saw in a customer image, kept for later turns.
 */
export interface IMessageAttachment {
    type: string;
    url?: string;
    key?: string;
    description?: string;
    /** Sticker only: the emoji the platform pairs with it. */
    emoji?: string;
    /** File only: the name shown on it, e.g. a menu PDF the bot sent. */
    name?: string;
}

/** What an inbound message answers, as stored on the message. */
export interface IMessageReplyTo {
    kind: 'message' | 'story' | 'post';
    /** The quoted message's platform id (for a post: the post or comment
     *  the comment answers). */
    externalId?: string;
    /** Our copy of the quoted message, when we have it. */
    messageId?: string;
    /** The quoted message's text, cut short, as it read when quoted. For a
     *  post: the thread's first post, whole. */
    text?: string;
    /** The quoted message was the customer's own, not the business's. */
    fromCustomer?: boolean;
    /** Post only: who wrote it, without the @. */
    author?: string;
    /** Post only: the post on the platform. */
    url?: string;
    /** Post only: the comments between the post and this one, oldest
     *  first, ending with the one it answers. */
    comments?: { author?: string; text?: string }[];
}

/** A Turn's images as apps/ai gets them. */
export interface ITurnImages {
    /** Fetchable image urls (stored ones already signed). */
    urls: string[];
    /** Images with no url, e.g. a Telegram photo whose download failed. */
    unviewable: number;
}

/** A file a person attached in a chat we host, as multer hands it over. */
export interface IChatUpload {
    buffer: Buffer;
    mimetype: string;
    size: number;
    originalname: string;
}

/** A chat upload as stored: an attachment that always has its key and name. */
export interface IStoredChatUpload extends IMessageAttachment {
    type: 'image' | 'file';
    key: string;
    name: string;
}
