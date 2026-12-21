import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_INTEGRATION_STATUS } from '../../enums/integration.enum';
import { IntegrationEntity } from '../entities/integration.entity';

@Injectable()
export class IntegrationRepository extends DatabaseRepository<IntegrationEntity> {
    constructor(em: EntityManager) {
        super(em, IntegrationEntity);
    }

    /** `null` is the platform scope (the admin bot), not "any workspace". */
    async existsActive(workspaceId: string | null): Promise<boolean> {
        return this.exists(this.activeFilter(workspaceId));
    }

    async findActive(workspaceId: string | null): Promise<IntegrationEntity[]> {
        return this.find(this.activeFilter(workspaceId));
    }

    private activeFilter(workspaceId: string | null) {
        return {
            workspace: workspaceId,
            status: ENUM_INTEGRATION_STATUS.ACTIVE,
            deleted: false,
        };
    }
}
