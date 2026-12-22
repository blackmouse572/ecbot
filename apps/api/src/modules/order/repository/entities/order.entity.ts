import {
    BigIntType,
    Collection,
    Entity,
    Enum,
    Index,
    ManyToOne,
    OneToMany,
    Property,
    Unique,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { CustomerEntity } from 'src/modules/customer/repository/entities/customer.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    ENUM_ORDER_DELIVERY_STATUS,
    ENUM_ORDER_SOURCE,
    ENUM_ORDER_STATUS,
} from '../../enums/order.enum';
import type { OrderItemEntity } from './order-item.entity';

export const OrderTableName = 'orders';

/**
 * A customer's order. Only CONFIRMED orders count as purchases for the
 * journey stage and the repurchase cycle; a bot draft from chat starts
 * PENDING until an operator confirms it.
 */
@Entity({ tableName: OrderTableName })
@Unique({ properties: ['workspace', 'code'] })
@Index({ properties: ['workspace', 'orderedAt'] })
@Index({ properties: ['customer', 'orderedAt'] })
export class OrderEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    // Erasing a customer erases their orders with them.
    @ManyToOne(() => CustomerEntity, { deleteRule: 'cascade' })
    customer: CustomerEntity;

    // Unique per workspace; CSV import skips rows whose code already exists.
    @Property({ type: 'varchar', length: 64 })
    code: string;

    // Minor units, like plan prices (1 = 1 đồng for VND).
    @Property({ type: new BigIntType('number'), default: 0 })
    total: number = 0;

    @Property({ type: 'varchar', length: 3 })
    currency: string;

    @Enum(() => ENUM_ORDER_STATUS)
    status: ENUM_ORDER_STATUS;

    @Enum(() => ENUM_ORDER_SOURCE)
    source: ENUM_ORDER_SOURCE;

    @Property({ type: 'timestamptz' })
    orderedAt: Date;

    @Property({ type: 'timestamptz', nullable: true })
    confirmedAt?: Date;

    @Property({ type: 'text', nullable: true })
    note?: string | null;

    // The conversation the bot drafted the order in, for the "vì sao" link.
    @Property({ type: 'uuid', nullable: true })
    conversationId?: string;

    // Where and who to deliver to, as the customer gave it for this order.
    // The customer's own phone stays on the customer.
    @Property({ type: 'varchar', length: 32, nullable: true })
    phone?: string | null;

    @Property({ type: 'text', nullable: true })
    address?: string | null;

    @Enum({
        items: () => ENUM_ORDER_DELIVERY_STATUS,
        default: ENUM_ORDER_DELIVERY_STATUS.NOT_DELIVERED,
    })
    deliveryStatus: ENUM_ORDER_DELIVERY_STATUS =
        ENUM_ORDER_DELIVERY_STATUS.NOT_DELIVERED;

    // "Cần kiểm tra": the bot was unsure, or an item had no price, so staff
    // check it before it counts.
    @Property({ type: 'boolean', default: false })
    needsReview: boolean = false;

    @OneToMany('OrderItemEntity', 'order', { orphanRemoval: true })
    items = new Collection<OrderItemEntity>(this);
}
