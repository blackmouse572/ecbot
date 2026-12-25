import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { IMarketingProfileDraft } from '../../interfaces/marketing-profile.interface';
import { MarketingProfileEntity } from '../entities/marketing-profile.entity';

@Injectable()
export class MarketingProfileRepository extends DatabaseRepository<MarketingProfileEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingProfileEntity);
    }

    /**
     * Marks an AI soạn hồ sơ run as started in one statement, so two clicks
     * can't both start a paid run. False when a run started after
     * `staleBefore` is still going.
     */
    async claimDraft(
        profile: MarketingProfileEntity,
        draft: IMarketingProfileDraft,
        staleBefore: Date
    ): Promise<boolean> {
        const rows: { id: string }[] = await this.em.getConnection().execute(
            `
            UPDATE marketing_profiles
            SET draft = ?::jsonb, updated_at = now()
            WHERE id = ?
                AND (draft IS NULL
                    OR draft->>'status' <> 'RUNNING'
                    OR (draft->>'startedAt')::timestamptz < ?)
            RETURNING id
            `,
            [JSON.stringify(draft), profile.id, staleBefore]
        );
        if (!rows.length) return false;
        profile.draft = draft;
        return true;
    }

    /** Puts `last` back, only while the run started at `startedAt` is on it. */
    async releaseDraft(
        profile: MarketingProfileEntity,
        startedAt: Date,
        last: IMarketingProfileDraft | null
    ): Promise<void> {
        await this.em.getConnection().execute(
            `
            UPDATE marketing_profiles
            SET draft = ?::jsonb, updated_at = now()
            WHERE id = ? AND (draft->>'startedAt')::timestamptz = ?
            `,
            [last ? JSON.stringify(last) : null, profile.id, startedAt]
        );
        profile.draft = last;
    }

    /** The profile as it is in the database now, edits made meanwhile included. */
    reload(profile: MarketingProfileEntity): Promise<MarketingProfileEntity> {
        return this.em.refreshOrFail(profile);
    }
}
