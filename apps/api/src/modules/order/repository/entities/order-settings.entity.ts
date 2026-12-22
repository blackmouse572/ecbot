import { Entity, ManyToOne, Property, Unique } from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import { ORDER_CODE_PREFIX } from '../../constants/order.constant';

export const OrderSettingsTableName = 'order_settings';

/**
 * How a workspace takes orders. One row per workspace, made by the first
 * save or the first generated code; until then the defaults apply.
 */
@Entity({ tableName: OrderSettingsTableName })
@Unique({ properties: ['workspace'] })
export class OrderSettingsEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    // "Quản lý đơn hàng trong Ecbot". Off hides the Đơn hàng screens; orders
    // placed through the shop's own tools are still recorded for marketing.
    @Property({ type: 'boolean', default: true })
    enabled: boolean = true;

    @Property({ type: 'varchar', length: 8, default: ORDER_CODE_PREFIX })
    codePrefix: string = ORDER_CODE_PREFIX;

    // The last number given to a generated code (LUMI-0042 is 42).
    @Property({ type: 'int', default: 0 })
    codeSeq: number = 0;
}
