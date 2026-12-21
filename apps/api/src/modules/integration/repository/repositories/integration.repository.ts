import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
    ENUM_INTEGRATION_PROVIDER,
    ENUM_INTEGRATION_STATUS,
} from '../../enums/integration.enum';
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

    // The health changes below are conditional updates, never read-then-write:
    // deliveries of one integration run at the same time on many instances.

    async markDelivered(id: string, at: Date): Promise<void> {
        await this.updateRaw(
            { id, status: ENUM_INTEGRATION_STATUS.ACTIVE },
            { failingSince: null, lastError: null, lastSuccessAt: at }
        );
    }

    async markFailing(id: string, lastError: string, at: Date): Promise<void> {
        await this.startFailing(id, at);
        await this.updateRaw(
            { id, status: ENUM_INTEGRATION_STATUS.ACTIVE },
            { lastError }
        );
    }

    /** True for the one caller that moved it from ACTIVE to ERROR. */
    async markCredentialInvalid(
        id: string,
        lastError: string,
        at: Date
    ): Promise<boolean> {
        await this.startFailing(id, at);

        const changed = await this.updateRaw(
            { id, status: ENUM_INTEGRATION_STATUS.ACTIVE },
            { status: ENUM_INTEGRATION_STATUS.ERROR, lastError }
        );

        return changed === 1;
    }

    /**
     * Turns off a webhook that has been failing since `cutoff` or longer.
     * True for the one caller that did it.
     */
    async disableFailingWebhook(
        id: string,
        lastError: string,
        cutoff: Date,
        at: Date
    ): Promise<boolean> {
        const changed = await this.updateRaw(
            {
                id,
                provider: ENUM_INTEGRATION_PROVIDER.WEBHOOK,
                status: ENUM_INTEGRATION_STATUS.ACTIVE,
                failingSince: { $lte: cutoff },
            },
            {
                status: ENUM_INTEGRATION_STATUS.DISABLED,
                disabledAt: at,
                lastError,
            }
        );

        return changed === 1;
    }

    /** Only the first failure of a streak sets `failingSince`. */
    private async startFailing(id: string, at: Date): Promise<void> {
        await this.updateRaw(
            {
                id,
                status: ENUM_INTEGRATION_STATUS.ACTIVE,
                failingSince: null,
            },
            { failingSince: at }
        );
    }

    private activeFilter(workspaceId: string | null) {
        return {
            workspace: workspaceId,
            status: ENUM_INTEGRATION_STATUS.ACTIVE,
            deleted: false,
        };
    }
}
