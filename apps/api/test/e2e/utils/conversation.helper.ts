import { EntityManager } from '@mikro-orm/postgresql';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { ChatbotEntity } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import { ContactPointEntity } from '@app/modules/customer/repository/entities/contact-point.entity';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';

/**
 * Gives contact points a conversation, one page per platform: Marketing
 * only counts customers it can still message. An unlinked page is
 * soft-deleted and keeps its conversations, as unlinking does. Call
 * `em.flush()` after.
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
    const pages = new Map<string, AccountEntity>();
    const page = (type: ENUM_ACCOUNT_TYPE, unlinked: boolean) => {
        const key = `${type}${unlinked ? '-unlinked' : ''}`;
        const found = pages.get(key);
        if (found) return found;
        const created = em.create(AccountEntity, {
            workspace,
            type,
            externalId: `${key}-${suffix}`,
            name: `Lumi ${key}`,
            slug: `lumi-${key.toLowerCase()}-${suffix}`,
            accessToken: unlinked ? '' : 'token',
            ...(unlinked && { deleted: true, deletedAt: new Date() }),
        });
        pages.set(key, created);
        return created;
    };

    return (contactPoint: ContactPointEntity, unlinked = false) =>
        em.create(ConversationEntity, {
            chatbot,
            account: page(contactPoint.platform, unlinked),
            contactPoint,
            senderId: contactPoint.externalSenderId,
        } as Partial<ConversationEntity> as ConversationEntity);
};
