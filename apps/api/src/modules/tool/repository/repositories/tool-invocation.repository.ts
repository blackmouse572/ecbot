import { Injectable } from '@nestjs/common';
import { EntityManager, EntityRepository, raw } from '@mikro-orm/postgresql';
import { ToolInvocationEntity } from 'src/modules/tool/repository/entities/tool-invocation.entity';
import { ENUM_TOOL_INVOCATION_STATUS } from 'src/modules/tool/enums/tool-invocation-status.enum';

@Injectable()
export class ToolInvocationRepository extends EntityRepository<ToolInvocationEntity> {
    constructor(em: EntityManager) {
        super(em, ToolInvocationEntity);
    }

    /** One page of an agent's calls in a workspace, newest first, and how
     * many there are. */
    async findPageByChatbotId(
        chatbotId: string,
        workspaceId: string,
        { limit, offset }: { limit: number; offset: number }
    ): Promise<[ToolInvocationEntity[], number]> {
        return this.findAndCount(
            {
                chatbot: { id: chatbotId, workspace: { id: workspaceId } },
            },
            { orderBy: { createdAt: 'desc' }, limit, offset }
        );
    }

    /** One page of a tool's calls, newest first, and how many there are. */
    async findPageByToolId(
        toolId: string,
        { limit, offset }: { limit: number; offset: number }
    ): Promise<[ToolInvocationEntity[], number]> {
        return this.findAndCount(
            { tool: { id: toolId } },
            { orderBy: { createdAt: 'desc' }, limit, offset }
        );
    }

    /** The newest calls that succeeded in a conversation, newest first. */
    async findSuccessfulByConversation(
        conversationId: string,
        limit: number
    ): Promise<ToolInvocationEntity[]> {
        return this.find(
            { conversationId, status: ENUM_TOOL_INVOCATION_STATUS.SUCCESS },
            { orderBy: { createdAt: 'desc' }, limit }
        );
    }

    /** Invocation counts for one tool since a date, keyed by status. */
    async countByStatus(
        toolId: string,
        since: Date
    ): Promise<Record<ENUM_TOOL_INVOCATION_STATUS, number>> {
        const rows = await this.createQueryBuilder('i')
            .select(['i.status', raw('count(*) as count')])
            .where({ tool: toolId, createdAt: { $gte: since } })
            .groupBy('i.status')
            .execute<
                {
                    status: ENUM_TOOL_INVOCATION_STATUS;
                    count: string | number;
                }[]
            >('all');
        const counts = { SUCCESS: 0, ERROR: 0, TIMEOUT: 0 };
        for (const row of rows) counts[row.status] = Number(row.count);
        return counts;
    }

    /** The newest successful calls in a conversation since a moment, oldest first. */
    async findSucceededInConversationSince(
        conversationId: string,
        since: Date,
        limit: number
    ): Promise<ToolInvocationEntity[]> {
        const newest = await this.find(
            {
                conversationId,
                status: ENUM_TOOL_INVOCATION_STATUS.SUCCESS,
                createdAt: { $gt: since },
            },
            { orderBy: { createdAt: 'desc' }, limit, populate: ['tool'] }
        );
        return newest.reverse();
    }

    async findLastInvokedAt(toolId: string): Promise<Date | null> {
        const last = await this.findOne(
            { tool: { id: toolId } },
            { orderBy: { createdAt: 'desc' }, fields: ['createdAt'] }
        );
        return last?.createdAt ?? null;
    }
}
