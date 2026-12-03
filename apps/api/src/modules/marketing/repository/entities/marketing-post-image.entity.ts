import { Entity, Index, ManyToOne, Property } from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';

export const MarketingPostImageTableName = 'marketing_post_images';

/**
 * A photo uploaded in Soạn bài. Kept so the shop's daily upload cap can be
 * counted and photos no post uses can be swept from the bucket.
 */
@Entity({ tableName: MarketingPostImageTableName })
@Index({ properties: ['workspace', 'createdAt'] })
@Index({ properties: ['createdAt'] })
export class MarketingPostImageEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    @Property({ type: 'varchar', length: 255 })
    key: string;

    @Property({ type: 'varchar', length: 500 })
    url: string;
}
