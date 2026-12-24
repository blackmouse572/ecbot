import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import { ConversationEntity } from '@app/modules/conversation/repository/entities/conversation.entity';
import {
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    CUSTOMER_ARRIVAL_KEY_MAX,
    CUSTOMER_ARRIVAL_LABEL_MAX,
} from '../../constants/customer-arrival.constant';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../../enums/customer-arrival.enum';
import { ICustomerArrivalDetail } from '../../interfaces/customer-arrival.interface';

export const CustomerArrivalTableName = 'customer_arrivals';

/**
 * "Khách đến từ": one time a customer reached a chat, and from where. The
 * customer is the conversation's, through its contact point, so a merge or
 * a widget visitor who later leaves a phone number needs no update here.
 */
@Entity({ tableName: CustomerArrivalTableName })
@Index({ properties: ['conversation', 'createdAt'] })
@Index({ properties: ['workspace', 'createdAt'] })
@Index({ properties: ['workspace', 'kind', 'key'] })
export class CustomerArrivalEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    @ManyToOne(() => ConversationEntity, { deleteRule: 'cascade' })
    conversation: ConversationEntity;

    @ManyToOne(() => AccountEntity, { deleteRule: 'cascade' })
    account: AccountEntity;

    @Enum(() => ENUM_CUSTOMER_ARRIVAL_KIND)
    kind: ENUM_CUSTOMER_ARRIVAL_KIND;

    @Property({ type: 'varchar', length: CUSTOMER_ARRIVAL_KEY_MAX })
    key: string;

    @Property({
        type: 'varchar',
        length: CUSTOMER_ARRIVAL_LABEL_MAX,
        nullable: true,
    })
    label?: string | null;

    @Property({ type: 'jsonb', default: '{}' })
    detail: ICustomerArrivalDetail = {};

    // The message that carried the signal; no FK, so erasing messages leaves
    // the arrival in the report.
    @Property({ type: 'uuid', nullable: true })
    messageId?: string | null;
}
