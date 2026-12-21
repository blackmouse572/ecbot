import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager, raw } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
    ENUM_INTEGRATION_PROVIDER,
    ENUM_INTEGRATION_STATUS,
} from '../../enums/integration.enum';
import { IntegrationEntity } from '../entities/integration.entity';

/** The integration as a delivery read it before sending. */
type UsedIntegration = Pick<
    IntegrationEntity,
    'id' | 'provider' | 'credential' | 'config'
>;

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
    // deliveries of one integration run at the same time on many instances. A
    // failure also has to match what the delivery used, so one that ends late
    // cannot mark an integration repaired in the meantime.

    async markDelivered(id: string, at: Date): Promise<void> {
        await this.updateRaw(
            { id, status: ENUM_INTEGRATION_STATUS.ACTIVE },
            { failingSince: null, lastError: null, lastSuccessAt: at }
        );
    }

    async markFailing(
        used: UsedIntegration,
        lastError: string,
        at: Date
    ): Promise<void> {
        await this.updateRaw(this.unchangedFilter(used), {
            lastError,
            failingSince: this.firstFailure(at),
        });
    }

    /** True for the one caller that moved it from ACTIVE to ERROR. */
    async markCredentialInvalid(
        used: UsedIntegration,
        lastError: string,
        at: Date
    ): Promise<boolean> {
        const changed = await this.updateRaw(this.unchangedFilter(used), {
            status: ENUM_INTEGRATION_STATUS.ERROR,
            lastError,
            failingSince: this.firstFailure(at),
        });

        return changed === 1;
    }

    /**
     * Turns off a webhook that has been failing since `cutoff` or longer.
     * True for the one caller that did it.
     */
    async disableFailingWebhook(
        used: UsedIntegration,
        lastError: string,
        cutoff: Date,
        at: Date
    ): Promise<boolean> {
        const changed = await this.updateRaw(
            {
                ...this.unchangedFilter(used),
                provider: ENUM_INTEGRATION_PROVIDER.WEBHOOK,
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
    private firstFailure(at: Date) {
        return raw('coalesce(failing_since, ?)', [at]);
    }

    /**
     * Still live, with the same credential. A webhook keeps its secret when
     * its address changes, so the address has to match too.
     */
    private unchangedFilter({
        id,
        provider,
        credential,
        config,
    }: UsedIntegration) {
        return {
            id,
            status: ENUM_INTEGRATION_STATUS.ACTIVE,
            deleted: false,
            credential,
            ...(provider === ENUM_INTEGRATION_PROVIDER.WEBHOOK && {
                config: { url: config.url },
            }),
        };
    }

    private activeFilter(workspaceId: string | null) {
        return {
            workspace: workspaceId,
            status: ENUM_INTEGRATION_STATUS.ACTIVE,
            deleted: false,
        };
    }
}
