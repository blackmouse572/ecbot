import {
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import { CUSTOMER_FACT_TEXT_MAX } from '../../constants/customer-fact.constant';
import {
    ENUM_CUSTOMER_FACT_KIND,
    ENUM_CUSTOMER_FACT_SOURCE,
} from '../../enums/customer-fact.enum';
import { CustomerEntity } from './customer.entity';

export const CustomerFactTableName = 'customer_facts';

/**
 * "Ghi nhớ": one lasting fact about a customer (an allergy, a preference,
 * who they come with). Deleted rows stay soft-deleted so the classifier does
 * not add back what staff removed.
 */
@Entity({ tableName: CustomerFactTableName })
@Index({ properties: ['customer', 'deleted'] })
export class CustomerFactEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    @ManyToOne(() => CustomerEntity, { deleteRule: 'cascade' })
    customer: CustomerEntity;

    @Enum(() => ENUM_CUSTOMER_FACT_KIND)
    kind: ENUM_CUSTOMER_FACT_KIND;

    @Property({ type: 'varchar', length: CUSTOMER_FACT_TEXT_MAX })
    text: string;

    @Enum(() => ENUM_CUSTOMER_FACT_SOURCE)
    source: ENUM_CUSTOMER_FACT_SOURCE;

    // The customer message the classifier learned it from; no FK, so erasing
    // messages leaves the fact alone.
    @Property({ type: 'uuid', nullable: true })
    sourceMessageId?: string | null;
}
