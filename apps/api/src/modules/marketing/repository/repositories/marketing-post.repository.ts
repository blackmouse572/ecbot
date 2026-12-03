import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_MARKETING_POST_STATUS as S } from '../../enums/marketing-post.enum';
import { MarketingPostEntity } from '../entities/marketing-post.entity';

@Injectable()
export class MarketingPostRepository extends DatabaseRepository<MarketingPostEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingPostEntity);
    }

    /**
     * Moves a due post to PUBLISHING; false when it is not due (cancelled,
     * moved later) or another task already took it.
     */
    async claimPublish(id: string, now: Date): Promise<boolean> {
        const changed = await this.em.nativeUpdate(
            MarketingPostEntity,
            { id, status: S.SCHEDULED, scheduledAt: { $lte: now } },
            { status: S.PUBLISHING }
        );
        return changed > 0;
    }

    /** Posts per status for the Bài đăng tabs. */
    async countByStatus(
        workspaceId: string
    ): Promise<Partial<Record<S, number>>> {
        const rows: { status: S; count: string }[] = await this.em
            .getConnection()
            .execute(
                `SELECT status, count(*) AS count FROM marketing_posts
                 WHERE workspace_id = ? AND deleted_at IS NULL
                 GROUP BY status`,
                [workspaceId]
            );
        return Object.fromEntries(rows.map(r => [r.status, Number(r.count)]));
    }
}
