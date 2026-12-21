import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { IOrderCodeNumber } from '../../interfaces/order.interface';
import { OrderSettingsEntity } from '../entities/order-settings.entity';

@Injectable()
export class OrderSettingsRepository extends DatabaseRepository<OrderSettingsEntity> {
    constructor(em: EntityManager) {
        super(em, OrderSettingsEntity);
    }

    /** Whether the workspace manages orders in Ecbot; on until turned off. */
    async isEnabled(workspaceId: string): Promise<boolean> {
        const settings = await this.findOne({ workspace: workspaceId });
        return settings?.enabled ?? true;
    }

    /**
     * Takes the workspace's next order number in one statement, so two
     * orders saved at once never get the same one. Makes the row if the
     * workspace has none yet.
     */
    async takeCodeNumber(workspaceId: string): Promise<IOrderCodeNumber> {
        const rows: { code_seq: number; code_prefix: string }[] = await this.em
            .getConnection()
            .execute(
                `INSERT INTO order_settings (workspace_id, code_seq)
                 VALUES (?, 1)
                 ON CONFLICT (workspace_id)
                 DO UPDATE SET code_seq = order_settings.code_seq + 1,
                    updated_at = now()
                 RETURNING code_seq, code_prefix`,
                [workspaceId]
            );
        return { number: rows[0].code_seq, prefix: rows[0].code_prefix };
    }
}
