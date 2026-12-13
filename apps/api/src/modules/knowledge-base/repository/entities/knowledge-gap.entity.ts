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
 * `askCount` instead of adding a row.
 */
@Entity({ tableName: KnowledgeGapTableName })
@Index({ properties: ['workspace', 'status'] })
@Unique({ properties: ['chatbot', 'questionKey'] })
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

    /** A rerun of the classifier on the same conversation counts once. */
    @Property({ type: 'uuid', nullable: true })
    lastConversationId?: string | null;

    @Enum({
        items: () => ENUM_KNOWLEDGE_GAP_STATUS,
        default: ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
    })
    status: ENUM_KNOWLEDGE_GAP_STATUS = ENUM_KNOWLEDGE_GAP_STATUS.OPEN;
}
