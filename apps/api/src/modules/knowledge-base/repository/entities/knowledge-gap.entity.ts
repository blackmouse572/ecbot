import {
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
    Unique,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { ChatbotEntity } from 'src/modules/chatbot/repository/entities/chatbot.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '../../enums/knowledge-gap-status.enum';

export const KnowledgeGapTableName = 'knowledge_gaps';

/**
 * A customer question the agent could not answer, found by the customer
 * classifier. The same question asked again (same `questionKey`) bumps
 * `askCount` instead of adding a row. The owner answers or dismisses it
 * through `status`; rows are not soft-deleted, and the unique index skips
 * soft-deleted rows so one never hides a question for good.
 */
@Entity({ tableName: KnowledgeGapTableName })
@Index({ properties: ['workspace', 'status'] })
@Unique({
    name: 'knowledge_gaps_chatbot_id_question_key_live_unique',
    expression:
        'create unique index "knowledge_gaps_chatbot_id_question_key_live_unique" on "knowledge_gaps" ("chatbot_id", "question_key") where "deleted_at" is null',
})
export class KnowledgeGapEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    @ManyToOne(() => ChatbotEntity)
    chatbot: ChatbotEntity;

    /** The question as the classifier wrote it, first time it was asked. */
    @Property({ type: 'varchar', length: 255 })
    question: string;

    /** See knowledgeGapKey(). */
    @Property({ type: 'varchar', length: 255 })
    questionKey: string;

    /** How many conversations asked it. */
    @Property({ type: 'integer', default: 1 })
    askCount: number = 1;

    @Property({ type: 'timestamptz' })
    lastAskedAt: Date = new Date();

    /**
     * Conversations that asked it, so a classifier rerun on any of them
     * (a new message, or rerunSince() after an outage) counts once.
     */
    @Property({ type: 'array', default: '{}' })
    askedConversationIds: string[] = [];

    @Enum({
        items: () => ENUM_KNOWLEDGE_GAP_STATUS,
        default: ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
    })
    status: ENUM_KNOWLEDGE_GAP_STATUS = ENUM_KNOWLEDGE_GAP_STATUS.OPEN;
}
