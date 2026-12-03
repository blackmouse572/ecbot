import { AccountEntity } from '@app/modules/account/repository/entities/account.entity';
import {
    Entity,
    Enum,
    ManyToOne,
    Property,
    Rel,
    Unique,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import {
    ENUM_MARKETING_POST_ERROR,
    ENUM_MARKETING_POST_TARGET_STATUS,
} from '../../enums/marketing-post.enum';
import type { MarketingPostEntity } from './marketing-post.entity';

export const MarketingPostTargetTableName = 'marketing_post_targets';

/** One account a post goes to, and what came of it there. */
@Entity({ tableName: MarketingPostTargetTableName })
// The unique (post, account) index also serves lookups by post.
@Unique({ properties: ['post', 'account'] })
export class MarketingPostTargetEntity extends DatabaseEntityBase {
    @ManyToOne('MarketingPostEntity', { deleteRule: 'cascade' })
    post: Rel<MarketingPostEntity>;

    @ManyToOne(() => AccountEntity, { deleteRule: 'cascade' })
    account: AccountEntity;

    @Enum({
        items: () => ENUM_MARKETING_POST_TARGET_STATUS,
        default: ENUM_MARKETING_POST_TARGET_STATUS.PENDING,
    })
    status: ENUM_MARKETING_POST_TARGET_STATUS =
        ENUM_MARKETING_POST_TARGET_STATUS.PENDING;

    /** The post's id on the channel. */
    @Property({ type: 'varchar', length: 255, nullable: true })
    remoteId?: string | null;

    /** "Xem bài": the live post, when the channel gives one. */
    @Property({ type: 'text', nullable: true })
    permalink?: string | null;

    /** Why the channel refused it, shown beside Thử lại. */
    @Property({ type: 'varchar', length: 500, nullable: true })
    error?: string | null;

    /** What kind of failure, so the app offers Bật đăng bài, Kênh or Thử lại. */
    @Enum({ items: () => ENUM_MARKETING_POST_ERROR, nullable: true })
    errorCode?: ENUM_MARKETING_POST_ERROR | null;

    @Property({ type: 'timestamptz', nullable: true })
    publishedAt?: Date | null;
}
