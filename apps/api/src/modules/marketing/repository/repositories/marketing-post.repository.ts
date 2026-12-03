import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
    MARKETING_POST_EARLY_TOLERANCE_MS,
    MARKETING_POST_STALE_CLAIM_MS,
} from '../../constants/marketing-post.constant';
import { ENUM_MARKETING_POST_STATUS as S } from '../../enums/marketing-post.enum';
import { MarketingPostEntity } from '../entities/marketing-post.entity';

@Injectable()
export class MarketingPostRepository extends DatabaseRepository<MarketingPostEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingPostEntity);
    }

    /**
     * Moves a due post to PUBLISHING; false when it is not due (cancelled,
     * moved later) or another task is publishing it now.
     */
    async claimPublish(id: string, now: Date): Promise<boolean> {
        const changed = await this.em.nativeUpdate(
            MarketingPostEntity,
            {
                id,
                $or: [
                    {
                        status: S.SCHEDULED,
                        // A task can arrive a moment before its time (clock
                        // skew, second-rounded schedules); turned away, it
                        // would be spent and the post never go out.
                        scheduledAt: {
                            $lte: new Date(
                                now.getTime() +
                                    MARKETING_POST_EARLY_TOLERANCE_MS
                            ),
                        },
                    },
                    // A run that died mid-way (timeout, crash) is taken over by
                    // the task's retry; targets already published are skipped.
                    {
                        status: S.PUBLISHING,
                        updatedAt: {
                            $lt: new Date(
                                now.getTime() - MARKETING_POST_STALE_CLAIM_MS
                            ),
                        },
                    },
                ],
            },
            { status: S.PUBLISHING, updatedAt: now }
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
