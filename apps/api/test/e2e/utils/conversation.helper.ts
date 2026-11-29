import { EntityManager } from '@mikro-orm/postgresql';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { ChatbotEntity } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { ContactPointEntity } from '@app/modules/customer/repository/entities/contact-point.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';

/**
 * Gives contact points a conversation, one page per platform: Marketing
 * only counts customers it can still message. Call `em.flush()` after.
 */
export const conversations = (
    em: EntityManager,
    workspace: WorkspaceEntity,
    suffix: string
) => {
    const chatbot = em.create(ChatbotEntity, {
        workspace,
        name: 'Lumi',
        primaryLanguage: 'vi',
        modelProvider: 'deepseek',
        modelTextName: 'deepseek-chat',
    } as Partial<ChatbotEntity> as ChatbotEntity);
    const pages = new Map<ENUM_ACCOUNT_TYPE, AccountEntity>();
    const page = (type: ENUM_ACCOUNT_TYPE) => {
        const found = pages.get(type);
        if (found) return found;
        const created = em.create(AccountEntity, {
            workspace,
            type,
            externalId: `${type}-${suffix}`,
            name: `Lumi ${type}`,
            slug: `lumi-${type.toLowerCase()}-${suffix}`,
            accessToken: 'token',
        });
        pages.set(type, created);
        return created;
    };

    return (contactPoint: ContactPointEntity) =>
        em.create(ConversationEntity, {
            chatbot,
            account: page(contactPoint.platform),
            contactPoint,
            senderId: contactPoint.externalSenderId,
        } as Partial<ConversationEntity> as ConversationEntity);
};
