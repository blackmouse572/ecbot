/** One line of an old chat, as the agent builder reads it to learn the shop. */
export interface ILearnChatLine {
    id: string;
    /** Written by the shop (a person or a bot), not the customer. */
    fromShop: boolean;
    text: string;
    at: Date;
}

/** What a channel tells the agent builder about its shop (`readForLearning`). */
export interface ILearnRead {
    /** The channel's own details as labelled lines, e.g. "Giờ mở cửa: ...". */
    profile: string[];
    /** Recent chats, newest first, each oldest line first. Empty where the
     *  platform keeps no history (WhatsApp, Telegram). */
    chats: ILearnChatLine[][];
}

export interface ILearnReadOptions {
    /** Only chats active since then. */
    since: Date;
    /** At most this many chats. */
    maxChats: number;
}
