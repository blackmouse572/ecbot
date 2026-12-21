import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_INTEGRATION_CHAT_LINK_STATUS } from '../../enums/integration.enum';
import { IntegrationChatLinkEntity } from '../entities/integration-chat-link.entity';

@Injectable()
export class IntegrationChatLinkRepository extends DatabaseRepository<IntegrationChatLinkEntity> {
    constructor(em: EntityManager) {
        super(em, IntegrationChatLinkEntity);
    }

    async findActiveByIntegrations(
        integrationIds: string[]
    ): Promise<IntegrationChatLinkEntity[]> {
        if (integrationIds.length === 0) return [];

        return this.find({
            integration: { $in: integrationIds },
            status: ENUM_INTEGRATION_CHAT_LINK_STATUS.ACTIVE,
            deleted: false,
        });
    }

    /** Only while the link still points at the chat that is gone. */
    async markInactive(id: string, externalChatId: string): Promise<void> {
        await this.updateRaw(
            {
                id,
                externalChatId,
                status: ENUM_INTEGRATION_CHAT_LINK_STATUS.ACTIVE,
            },
            { status: ENUM_INTEGRATION_CHAT_LINK_STATUS.INACTIVE }
        );
    }
}
