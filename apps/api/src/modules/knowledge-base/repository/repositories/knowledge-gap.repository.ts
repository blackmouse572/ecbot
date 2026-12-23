import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { IDatabaseFindAllOptions } from '@app/common/database/interfaces/database.interface';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '../../enums/knowledge-gap-status.enum';
import { knowledgeGapKey } from '../../utils/knowledge-gap-key.util';
import { ChatbotTableName } from '@app/modules/chatbot/repository/entities/chatbot.entity';
import {
    KnowledgeGapEntity,
    KnowledgeGapTableName,
} from '../entities/knowledge-gap.entity';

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

    /**
     * Open questions of the workspace's live agents; with a conversation, only
     * the ones it asked.
     */
    private openFilter(workspaceId: string, conversationId?: string) {
        return {
            workspace: workspaceId,
            status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
            deletedAt: null,
            chatbot: { deletedAt: null },
            ...(conversationId && {
                askedConversationIds: { $contains: [conversationId] },
            }),
        };
    }

    async findOpenByWorkspace(
        workspaceId: string,
        options?: IDatabaseFindAllOptions,
        conversationId?: string
    ): Promise<KnowledgeGapEntity[]> {
        return this.find(this.openFilter(workspaceId, conversationId), options);
    }

    async countOpenByWorkspace(
        workspaceId: string,
        conversationId?: string
    ): Promise<number> {
        return this.getTotal(this.openFilter(workspaceId, conversationId));
    }

    /**
     * A `find` fragment on conversations that asked an open question of a
     * live agent (Hội thoại's Thiếu kiến thức), as a plain sub-query value so
     * one fragment serves both a page and its count.
     */
    openConversationFilter(workspaceId: string): Record<string, any> {
        const knex = this.em.getKnex();
        const conversationIds = knex(`${KnowledgeGapTableName} as g`)
            .join(`${ChatbotTableName} as c`, 'c.id', 'g.chatbot_id')
            .select(knex.raw('unnest(??)::uuid', ['g.asked_conversation_ids']))
            .where('g.workspace_id', workspaceId)
            .andWhere('g.status', ENUM_KNOWLEDGE_GAP_STATUS.OPEN)
            .whereNull('g.deleted_at')
            .whereNull('c.deleted_at');
        return { id: { $in: conversationIds } };
    }

    async findOpenInWorkspace(
        workspaceId: string,
        id: string
    ): Promise<KnowledgeGapEntity | null> {
        return this.findOne(
            { ...this.openFilter(workspaceId), id },
            { populate: ['chatbot'] }
        );
    }
}
