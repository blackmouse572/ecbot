import {
    Collection,
    Entity,
    Enum,
    Index,
    ManyToOne,
    OneToMany,
    Property,
} from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    ENUM_MARKETING_POST_SOURCE,
    ENUM_MARKETING_POST_STATUS,
} from '../../enums/marketing-post.enum';
import { IMarketingPostVariants } from '../../interfaces/marketing-post.interface';
import { MarketingPostTargetEntity } from './marketing-post-target.entity';

export const MarketingPostTableName = 'marketing_posts';

/**
 * One post a shop writes once (Soạn bài) and sends to many Pages and
 * accounts, now or at a set time. Each account gets a target row.
 */
@Entity({ tableName: MarketingPostTableName })
@Index({ properties: ['workspace', 'status'] })
// The photo sweep asks which posts hold a photo's link.
@Index({
    name: 'marketing_posts_image_urls_index',
    expression:
        'create index "marketing_posts_image_urls_index" on "marketing_posts" using gin ("image_urls" jsonb_path_ops)',
})
export class MarketingPostEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    /** What the shop wrote; channels without a version get this. */
    @Property({ type: 'text' })
    text: string;

    @Property({ type: 'jsonb', default: '[]' })
    imageUrls: string[] = [];

    /** The AI version per channel, as the shop last edited it. */
    @Property({ type: 'jsonb', default: '{}' })
    variants: IMarketingPostVariants = {};

    @Enum({
        items: () => ENUM_MARKETING_POST_STATUS,
        default: ENUM_MARKETING_POST_STATUS.DRAFT,
    })
    status: ENUM_MARKETING_POST_STATUS = ENUM_MARKETING_POST_STATUS.DRAFT;

    @Enum({
        items: () => ENUM_MARKETING_POST_SOURCE,
        default: ENUM_MARKETING_POST_SOURCE.MANUAL,
    })
    source: ENUM_MARKETING_POST_SOURCE = ENUM_MARKETING_POST_SOURCE.MANUAL;

    /** Gợi ý: why the bot suggested it, shown above the card. */
    @Property({ type: 'varchar', length: 200, nullable: true })
    reason?: string | null;

    /** Gợi ý: the content pillar (Trụ cột nội dung) the bot wrote it for. */
    @Property({ type: 'varchar', length: 80, nullable: true })
    pillar?: string | null;

    /** When it goes out; null for a draft. */
    @Property({ type: 'timestamptz', nullable: true })
    scheduledAt?: Date | null;

    /** When the last account was done with it. */
    @Property({ type: 'timestamptz', nullable: true })
    publishedAt?: Date | null;

    @OneToMany(() => MarketingPostTargetEntity, t => t.post, {
        orphanRemoval: true,
    })
    targets = new Collection<MarketingPostTargetEntity>(this);
}
