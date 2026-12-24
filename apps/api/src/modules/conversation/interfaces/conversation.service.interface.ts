import { IConversationWaitingCounts } from './conversation.interface';
import {
    IDatabaseFindAllOptions,
    IDatabaseFindOneOptions,
} from '@app/common/database/interfaces/database.interface';
import { ConversationGetResponseDto } from '../dtos/response/conversation.get.response.dto';
import { ConversationEntity } from '../repository/entities/conversation.entity';
import { ENUM_CONVERSATION_STATUS } from '../enums/conversation.enum';

export interface IConversationFindOrCreate {
    chatbotId: string;
    accountId: string;
    senderId: string;
    contactPointId?: string;
    /** When the first message was said; imported history passes its own time. Default now. */
    lastMessageAt?: Date;
}

export interface IConversationService {
    findOrCreate(
        params: IConversationFindOrCreate
    ): Promise<ConversationEntity>;
    findBySender(
        chatbotId: string,
        accountId: string,
        senderId: string
    ): Promise<ConversationEntity | null>;
    findOneById(id: string): Promise<ConversationEntity | null>;
    recordCustomerReceipt(
        conversationId: string,
        kind: 'delivery' | 'read',
        receipt: { at?: Date | string; externalMessageIds?: string[] }
    ): Promise<void>;
    findByWorkspace(
        workspaceId: string,
        find?: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<ConversationEntity[]>;
    countByWorkspace(
        workspaceId: string,
        find?: Record<string, any>
    ): Promise<number>;
    countWaiting(workspaceId: string): Promise<IConversationWaitingCounts>;
    updateStatus(
        conversationId: string,
        status: ENUM_CONVERSATION_STATUS,
        reason?: string
    ): Promise<ConversationEntity>;
    reopenIfResolved(conversation: ConversationEntity): Promise<void>;
    setBotEnabled(
        conversationId: string,
        botEnabled: boolean,
        reason?: string
    ): Promise<ConversationEntity>;
    setTimezone(
        conversationId: string,
        timezone: string | null
    ): Promise<ConversationEntity>;
    recordFallback(
        chatbotId: string,
        accountId: string,
        senderId: string,
        fallbackThreshold: number
    ): Promise<{ triggered: boolean; conversation: ConversationEntity }>;
    detectHandoffKeywords(
        message: string,
        keywords: string[]
    ): IHandoffKeywordMatch | null;
    touchLastMessage(
        chatbotId: string,
        accountId: string,
        senderId: string,
        at?: Date
    ): Promise<void>;
    resetFallbackCount(conversationId: string): Promise<void>;
    mapGet(conversation: ConversationEntity): ConversationGetResponseDto;
    mapList(
        conversations: ConversationEntity[],
        unreadCounts?: Map<string, number>
    ): ConversationGetResponseDto[];
    findOneByIdInWorkspace(
        id: string,
        workspaceId: string,
        options?: IDatabaseFindOneOptions
    ): Promise<ConversationEntity | null>;
    markConversationRead(
        operatorId: string,
        conversationId: string
    ): Promise<void>;
    getUnreadCounts(
        operatorId: string,
        conversationIds: string[],
        workspaceId: string
    ): Promise<Map<string, number>>;
}

/**
 * A handoff keyword found in a customer message. `custom` is one of the
 * chatbot owner's keywords, `default` one of the built-in list.
 */
export interface IHandoffKeywordMatch {
    keyword: string;
    source: 'custom' | 'default';
}
