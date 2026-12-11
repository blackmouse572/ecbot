import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_CHATBOT_STATUS } from '../../enums/chatbot.enum';
import { ChatbotEntity } from '../entities/chatbot.entity';

@Injectable()
export class ChatbotRepository extends DatabaseRepository<ChatbotEntity> {
    constructor(em: EntityManager) {
        super(em, ChatbotEntity);
    }

    async findByWorkspace(workspaceId: string): Promise<ChatbotEntity[]> {
        return this.find(
            { workspace: workspaceId },
            { populate: ['workspace', 'createdBy'] }
        );
    }

    async findActiveByWorkspace(workspaceId: string): Promise<ChatbotEntity[]> {
        return this.find(
            { workspace: workspaceId, status: ENUM_CHATBOT_STATUS.ACTIVE },
            { populate: ['workspace', 'createdBy'] }
        );
    }

    /**
     * The agent whose clock the shop keeps: its first active agent, else
     * its first agent. Null when the workspace has none.
     */
    async findClockAgent(
        workspaceId: string
    ): Promise<Pick<ChatbotEntity, 'timezone'> | null> {
        // Soft delete leaves status ACTIVE, so deletedAt must be filtered.
        const oldest = async (status?: ENUM_CHATBOT_STATUS) => {
            const [agent] = await this.find<ChatbotEntity>(
                {
                    workspace: workspaceId,
                    deletedAt: null,
                    ...(status && { status }),
                },
                { orderBy: { createdAt: 'ASC' }, limit: 1 }
            );
            return agent ?? null;
        };
        return (await oldest(ENUM_CHATBOT_STATUS.ACTIVE)) ?? oldest();
    }

    async findByName(
        name: string,
        workspaceId?: string
    ): Promise<ChatbotEntity | null> {
        const filters: any = { name };
        if (workspaceId) {
            filters.workspace = workspaceId;
        }
        return this.findOne(filters);
    }
}
