import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MarketingSettingsEntity } from '../entities/marketing-settings.entity';

@Injectable()
export class MarketingSettingsRepository extends DatabaseRepository<MarketingSettingsEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingSettingsEntity);
    }

    /** Workspaces with Gợi ý on that have no suggestions for `week` yet. */
    async findPostSuggestDue(week: string): Promise<string[]> {
        const rows: { workspace_id: string }[] = await this.em
            .getConnection()
            .execute(
                `SELECT workspace_id FROM marketing_settings
                 WHERE deleted_at IS NULL
                    AND (post_suggest ->> 'enabled')::boolean IS TRUE
                    AND (post_suggest ->> 'lastWeek') IS DISTINCT FROM ?`,
                [week]
            );
        return rows.map(r => r.workspace_id);
    }
}
