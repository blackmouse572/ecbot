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

    /** Gợi ý: last week's leftovers go when the new ones come. */
    async deleteSuggestions(workspaceId: string): Promise<void> {
        await this.em
            .getConnection()
            .execute(
                `DELETE FROM marketing_posts WHERE workspace_id = ? AND status = ?`,
                [workspaceId, S.SUGGESTED]
            );
    }

    /** Gợi ý, Kho kiến thức: the newest notes and products, cut short. */
    async suggestKnowledge(
        workspaceId: string,
        limit: number,
        snippet: number
    ): Promise<{ title: string; content: string }[]> {
        return this.em.getConnection().execute(
            `SELECT i.title, left(coalesce(i.content, ''), ?) AS content
             FROM knowledge_base_items i
             JOIN knowledge_bases b ON b.id = i.knowledge_base_id
             WHERE b.workspace_id = ? AND b.deleted_at IS NULL
                AND i.deleted_at IS NULL AND i.type <> 'MEDIA'
             ORDER BY i.created_at DESC
             LIMIT ?`,
            [snippet, workspaceId, limit]
        );
    }

    /** AI soạn hồ sơ: the newest posts that went out, as the shop wrote them. */
    async recentPublishedTexts(
        workspaceId: string,
        limit: number,
        snippet: number
    ): Promise<string[]> {
        const rows: { text: string }[] = await this.em.getConnection().execute(
            `SELECT left(text, ?) AS text FROM marketing_posts
                 WHERE workspace_id = ? AND deleted_at IS NULL AND status = ?
                 ORDER BY published_at DESC NULLS LAST
                 LIMIT ?`,
            [snippet, workspaceId, S.PUBLISHED, limit]
        );
        return rows.map(r => r.text);
    }

    /** Gợi ý, Tiếp thị: offers the shop sent in the last 30 days. */
    async suggestOffers(
        workspaceId: string,
        since: Date,
        limit: number,
        snippet: number
    ): Promise<{ name: string; text: string }[]> {
        return this.em.getConnection().execute(
            `SELECT name, left(text, ?) AS text FROM marketing_sends
             WHERE workspace_id = ? AND deleted_at IS NULL AND created_at >= ?
             ORDER BY created_at DESC
             LIMIT ?`,
            [snippet, workspaceId, since.toISOString(), limit]
        );
    }

    /** Gợi ý, câu khách hỏi: what customers wrote this week, newest first. */
    async suggestQuestions(
        workspaceId: string,
        since: Date,
        limit: number
    ): Promise<string[]> {
        const rows: { text: string }[] = await this.em.getConnection().execute(
            `SELECT m.text FROM messages m
             JOIN conversations c ON c.id = m.conversation_id
             JOIN accounts a ON a.id = c.account_id
             WHERE a.workspace_id = ? AND m.direction = 'INBOUND'
                AND m.deleted_at IS NULL AND m.created_at >= ?
                AND length(m.text) BETWEEN 8 AND 300
             ORDER BY m.created_at DESC
             LIMIT ?`,
            [workspaceId, since.toISOString(), limit]
        );
        return rows.map(r => r.text);
    }

    /**
     * Dịp sắp tới: per day of the shop's calendar, from `from` up to `to`,
     * the posts going out (or gone out) and the Gợi ý waiting. Drafts don't
     * count.
     */
    async countByDay(
        workspaceId: string,
        from: Date,
        to: Date,
        timeZone: string
    ): Promise<Record<string, { posts: number; suggested: number }>> {
        const rows: { day: string; posts: string; suggested: string }[] =
            await this.em.getConnection().execute(
                `SELECT to_char(coalesce(published_at, scheduled_at) AT TIME ZONE ?, 'YYYY-MM-DD') AS day,
                    count(*) FILTER (WHERE status <> ?) AS posts,
                    count(*) FILTER (WHERE status = ?) AS suggested
                 FROM marketing_posts
                 WHERE workspace_id = ? AND deleted_at IS NULL
                    AND status <> ?
                    AND coalesce(published_at, scheduled_at) >= ?
                    AND coalesce(published_at, scheduled_at) < ?
                 GROUP BY day`,
                [
                    timeZone,
                    S.SUGGESTED,
                    S.SUGGESTED,
                    workspaceId,
                    S.DRAFT,
                    from.toISOString(),
                    to.toISOString(),
                ]
            );
        return Object.fromEntries(
            rows.map(r => [
                r.day,
                { posts: Number(r.posts), suggested: Number(r.suggested) },
            ])
        );
    }

    /** Trụ cột nội dung, 30 ngày qua: posts per pillar Gợi ý filed them under. */
    async countByPillar(
        workspaceId: string,
        since: Date
    ): Promise<Record<string, number>> {
        const rows: { pillar: string; count: string }[] = await this.em
            .getConnection()
            .execute(
                `SELECT pillar, count(*) AS count FROM marketing_posts
                 WHERE workspace_id = ? AND deleted_at IS NULL
                    AND pillar IS NOT NULL
                    AND status NOT IN (?, ?)
                    AND coalesce(published_at, scheduled_at) >= ?
                 GROUP BY pillar`,
                [workspaceId, S.SUGGESTED, S.DRAFT, since.toISOString()]
            );
        return Object.fromEntries(rows.map(r => [r.pillar, Number(r.count)]));
    }
}
