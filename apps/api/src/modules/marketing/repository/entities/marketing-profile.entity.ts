import { Entity, ManyToOne, Property, Unique } from '@mikro-orm/postgresql';
import { DatabaseEntityBase } from 'src/common/database/bases/database.entity';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import {
    IMarketingProfileCompetitor,
    IMarketingProfileDraft,
    IMarketingProfileFacts,
    IMarketingProfileMessage,
    IMarketingProfilePillar,
    IMarketingProfileShopDate,
    IMarketingProfileVoice,
} from '../../interfaces/marketing-profile.interface';

export const MarketingProfileTableName = 'marketing_profiles';

/**
 * The shop's content profile (Bài đăng tabs Thông điệp, Giọng thương hiệu,
 * Đối thủ, and its own dates). One row per workspace once something is
 * saved; every marketing writer reads it.
 */
@Entity({ tableName: MarketingProfileTableName })
@Unique({ properties: ['workspace'] })
export class MarketingProfileEntity extends DatabaseEntityBase {
    @ManyToOne(() => WorkspaceEntity)
    workspace: WorkspaceEntity;

    @Property({ type: 'jsonb', default: '[]' })
    messages: IMarketingProfileMessage[] = [];

    @Property({ type: 'jsonb', default: '[]' })
    pillars: IMarketingProfilePillar[] = [];

    /** Null until the shop saves it; the agent's voice fills in till then. */
    @Property({ type: 'jsonb', nullable: true })
    voice?: IMarketingProfileVoice | null;

    @Property({ type: 'jsonb', nullable: true })
    facts?: IMarketingProfileFacts | null;

    @Property({ type: 'jsonb', default: '[]' })
    competitors: IMarketingProfileCompetitor[] = [];

    @Property({ type: 'jsonb', default: '[]' })
    shopDates: IMarketingProfileShopDate[] = [];

    /** The last AI soạn hồ sơ run; null until a shop starts one. */
    @Property({ type: 'jsonb', nullable: true })
    draft?: IMarketingProfileDraft | null;
}
