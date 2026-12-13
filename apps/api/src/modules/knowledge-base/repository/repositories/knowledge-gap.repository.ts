import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '../../enums/knowledge-gap-status.enum';
import { knowledgeGapKey } from '../../utils/knowledge-gap-key.util';
import { KnowledgeGapEntity } from '../entities/knowledge-gap.entity';

@Injectable()
export class KnowledgeGapRepository extends DatabaseRepository<KnowledgeGapEntity> {
    constructor(em: EntityManager) {
        super(em, KnowledgeGapEntity);
    }

    /**
     * Records that a conversation asked `question`. One statement, so two
     * classifier runs at once never add the same question twice. Each
     * conversation counts once, however often the classifier reruns on it.
     * An added or dismissed question stays as the owner left it.
     */
    async recordAsked(input: {
        workspaceId: string;
        chatbotId: string;
        conversationId: string;
        question: string;
    }): Promise<void> {
        const key = knowledgeGapKey(input.question);

        if (!key) return;

        await this.em.getConnection().execute(
            `insert into "knowledge_gaps" as "gap"
                ("workspace_id", "chatbot_id", "question", "question_key",
                 "asked_conversation_ids", "last_asked_at")
             values (?, ?, ?, ?, array[?]::text[], now())
             on conflict ("chatbot_id", "question_key")
                where "deleted_at" is null
             do update set
                "ask_count" = "gap"."ask_count" + 1,
                "asked_conversation_ids" = "gap"."asked_conversation_ids"
                    || excluded."asked_conversation_ids",
                "last_asked_at" = now(),
                "updated_at" = now()
             where "gap"."status" = ?
                and not "gap"."asked_conversation_ids"
                    @> excluded."asked_conversation_ids"`,
            [
                input.workspaceId,
                input.chatbotId,
                input.question.trim().slice(0, 255),
                key,
                input.conversationId,
                ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
            ]
        );
    }
}
