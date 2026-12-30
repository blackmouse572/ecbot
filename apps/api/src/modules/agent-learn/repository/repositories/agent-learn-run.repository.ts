import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from '@app/common/pagination/enums/pagination.enum';
import {
    ENUM_AGENT_LEARN_RUN_STATUS,
    ENUM_AGENT_LEARN_STEP,
} from '../../enums/agent-learn.enum';
import { WorkspaceEntity } from '@app/modules/workspace/repository/entities/workspace.entity';
import { AgentLearnRunEntity } from '../entities/agent-learn-run.entity';

const ACTIVE = [
    ENUM_AGENT_LEARN_RUN_STATUS.QUEUED,
    ENUM_AGENT_LEARN_RUN_STATUS.RUNNING,
];

@Injectable()
export class AgentLearnRunRepository extends DatabaseRepository<AgentLearnRunEntity> {
    constructor(em: EntityManager) {
        super(em, AgentLearnRunEntity, []);
    }

    async findInWorkspace(
        workspaceId: string,
        id: string,
        withDraft = false
    ): Promise<AgentLearnRunEntity | null> {
        return this.findOne(
            { id, workspace: workspaceId, deletedAt: null },
            { populate: withDraft ? ['draft', 'chatbot'] : ['chatbot'] }
        );
    }

    /** The workspace's run still working, if any: one at a time. */
    async findActive(workspaceId: string): Promise<AgentLearnRunEntity | null> {
        return this.findOne({
            workspace: workspaceId,
            status: { $in: ACTIVE },
            deletedAt: null,
        });
    }

    /** Runs the agent list shows: working, or done and not yet used. */
    async findOpen(workspaceId: string): Promise<AgentLearnRunEntity[]> {
        return this.find(
            {
                workspace: workspaceId,
                status: {
                    $in: [...ACTIVE, ENUM_AGENT_LEARN_RUN_STATUS.DONE],
                },
                // A draft the builder already made an agent from shows as that
                // agent. Agents are soft-deleted, so a deleted one frees the draft.
                $or: [
                    { chatbot: null },
                    { chatbot: { deletedAt: { $ne: null } } },
                ],
                deletedAt: null,
            },
            {
                order: {
                    createdAt: ENUM_PAGINATION_ORDER_DIRECTION_TYPE.DESC,
                },
            }
        );
    }

    async createQueued(data: {
        workspaceId: string;
        userId: string;
        accountIds: string[];
        chatsPerChannel: number;
        agentName: string | null;
    }): Promise<AgentLearnRunEntity> {
        const run = this.em.create(AgentLearnRunEntity, {
            workspace: this.em.getReference(WorkspaceEntity, data.workspaceId),
            createdBy: data.userId,
            status: ENUM_AGENT_LEARN_RUN_STATUS.QUEUED,
            accountIds: data.accountIds,
            chatsPerChannel: data.chatsPerChannel,
            agentName: data.agentName,
        });
        await this.em.persistAndFlush(run);
        return run;
    }

    /**
     * Takes the run for one job delivery in a single update: a queued run, or
     * a running one whose worker died before `staleBefore`. Cloud Tasks can
     * deliver twice; only one delivery gets `true`.
     */
    async claimForJob(id: string, staleBefore: Date): Promise<boolean> {
        const claimed = await this.em.nativeUpdate(
            AgentLearnRunEntity,
            {
                id,
                deletedAt: null,
                $or: [
                    { status: ENUM_AGENT_LEARN_RUN_STATUS.QUEUED },
                    {
                        status: ENUM_AGENT_LEARN_RUN_STATUS.RUNNING,
                        startedAt: { $lt: staleBefore },
                    },
                ],
            },
            {
                status: ENUM_AGENT_LEARN_RUN_STATUS.RUNNING,
                step: ENUM_AGENT_LEARN_STEP.READ,
                startedAt: new Date(),
            }
        );
        return claimed > 0;
    }

    async findForJob(id: string): Promise<AgentLearnRunEntity | null> {
        return this.findOne(
            { id, deletedAt: null },
            { populate: ['workspace', 'createdBy'] }
        );
    }

    async flush(): Promise<void> {
        await this.em.flush();
    }

    /** Hard-deletes runs created before `before`: their drafts hold the shop's quotes. */
    async deleteCreatedBefore(before: Date): Promise<number> {
        return this.em.nativeDelete(AgentLearnRunEntity, {
            createdAt: { $lt: before },
        });
    }
}
