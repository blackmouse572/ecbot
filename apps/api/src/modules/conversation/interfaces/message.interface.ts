import type { MessageReaction } from '../repository/entities/message.entity';
/** One inbound customer message the bot never answered. */
export interface IUnansweredInboundRow {
    messageId: string;
    createdAt: Date;
    conversationId: string;
    chatbotId: string;
    workspaceId: string;
    /** Account type, i.e. the channel the customer wrote on. */
    platform: string;
}

/** One reaction change on a message, from a customer or staff. */
export interface IMessageReactionChange {
    emoji: string;
    actorType: MessageReaction['actorType'];
    actorId?: string;
    reactionExternalId?: string;
    action: 'react' | 'unreact';
    at: string;
}
