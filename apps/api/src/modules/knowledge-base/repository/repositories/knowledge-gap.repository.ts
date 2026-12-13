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
     * classifier runs at once never add the same question twice. An added or
     * dismissed question stays as the owner left it.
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
            `insert into "knowledge_gaps"
                ("workspace_id", "chatbot_id", "question", "question_key",
                 "last_conversation_id", "last_asked_at")
             values (?, ?, ?, ?, ?, now())
             on conflict ("chatbot_id", "question_key") do update set
                "ask_count" = "knowledge_gaps"."ask_count" + case
                    when "knowledge_gaps"."last_conversation_id"
                         is distinct from excluded."last_conversation_id"
                    then 1 else 0 end,
                "last_asked_at" = now(),
                "last_conversation_id" = excluded."last_conversation_id",
                "updated_at" = now()
             where "knowledge_gaps"."status" = ?`,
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
