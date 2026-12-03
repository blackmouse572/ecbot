import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { WorkspaceEntity } from 'src/modules/workspace/repository/entities/workspace.entity';
import { MarketingPostImageEntity } from '../entities/marketing-post-image.entity';

@Injectable()
export class MarketingPostImageRepository extends DatabaseRepository<MarketingPostImageEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingPostImageEntity);
    }

    async record(workspaceId: string, key: string, url: string): Promise<void> {
        await this.create({
            workspace: this.em.getReference(WorkspaceEntity, workspaceId),
            key,
            url,
        });
    }

    /** Photos the shop uploaded since then (the daily cap). */
    async countSince(workspaceId: string, since: Date): Promise<number> {
        const [row]: { count: string }[] = await this.em
            .getConnection()
            .execute(
                `SELECT count(*) AS count FROM marketing_post_images
                 WHERE workspace_id = ? AND created_at >= ?`,
                [workspaceId, since.toISOString()]
            );
        return Number(row?.count ?? 0);
    }

    /** Photos uploaded before then that no post (draft or sent) still uses. */
    async findUnused(
        before: Date,
        limit: number
    ): Promise<{ id: string; key: string }[]> {
        return this.em.getConnection().execute(
            `SELECT i.id, i.key FROM marketing_post_images i
             WHERE i.created_at < ?
                AND NOT EXISTS (
                    SELECT 1 FROM marketing_posts p
                    WHERE p.workspace_id = i.workspace_id
                        AND p.deleted_at IS NULL
                        AND p.image_urls @> jsonb_build_array(i.url)
                )
             ORDER BY i.created_at
             LIMIT ?`,
            [before.toISOString(), limit]
        );
    }

    async deleteByIds(ids: string[]): Promise<void> {
        await this.em.nativeDelete(MarketingPostImageEntity, {
            id: { $in: ids },
        });
    }
}
