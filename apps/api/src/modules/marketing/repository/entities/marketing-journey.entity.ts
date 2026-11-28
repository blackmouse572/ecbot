import {
    Entity,
    Enum,
    Index,
    ManyToOne,
    Property,
    Unique,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { CustomerEntity } from 'src/modules/customer/repository/entities/customer.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    ENUM_MARKETING_JOURNEY_STATUS,
    ENUM_MARKETING_JOURNEY_STOP,
} from '../../enums/marketing-journey.enum';
import { IMarketingStepPath } from '../../interfaces/marketing-step.interface';
import { MarketingSendEntity } from './marketing-send.entity';

export const MarketingJourneyTableName = 'marketing_journeys';

/**
 * One customer going through a send's steps (#506): the step they are on,
 * and when it is due. A customer goes through a send's steps once.
 */
@Entity({ tableName: MarketingJourneyTableName })
@Unique({ properties: ['send', 'customer'] })
@Index({ properties: ['status', 'dueAt'] })
export class MarketingJourneyEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    @ManyToOne(() => MarketingSendEntity, { deleteRule: 'cascade' })
    send: MarketingSendEntity;

    // Erasing a customer erases where they were in the steps.
    @ManyToOne(() => CustomerEntity, { deleteRule: 'cascade' })
    customer: CustomerEntity;

    @Enum({
        items: () => ENUM_MARKETING_JOURNEY_STATUS,
        default: ENUM_MARKETING_JOURNEY_STATUS.RUNNING,
    })
    status: ENUM_MARKETING_JOURNEY_STATUS =
        ENUM_MARKETING_JOURNEY_STATUS.RUNNING;

    @Enum({ items: () => ENUM_MARKETING_JOURNEY_STOP, nullable: true })
    stopReason?: ENUM_MARKETING_JOURNEY_STOP | null;

    /** The step to run next. */
    @Property({ type: 'jsonb' })
    path: IMarketingStepPath;

    /** When that step runs; null once the customer is through. */
    @Property({ type: 'timestamptz', nullable: true })
    dueAt?: Date | null;

    /** Orders from here on stop the steps ("Khách đặt đơn"). */
    @Property({ type: 'timestamptz' })
    startedAt: Date;

    /** The customer wrote after one of these steps' messages went out. */
    @Property({ type: 'timestamptz', nullable: true })
    repliedAt?: Date | null;
}
