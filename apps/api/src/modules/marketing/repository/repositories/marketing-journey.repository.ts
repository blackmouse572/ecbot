import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { ENUM_ORDER_STATUS } from '@app/modules/order/enums/order.enum';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MARKETING_JOURNEY_LEASE_MINUTES } from '../../constants/marketing-journey.constant';
import {
    ENUM_MARKETING_JOURNEY_STATUS as J,
    ENUM_MARKETING_JOURNEY_STOP,
} from '../../enums/marketing-journey.enum';
import { ENUM_MARKETING_MESSAGE_STATUS as S } from '../../enums/marketing-send.enum';
import { IMarketingStepPath } from '../../interfaces/marketing-step.interface';
import { MarketingJourneyEntity } from '../entities/marketing-journey.entity';

@Injectable()
export class MarketingJourneyRepository extends DatabaseRepository<MarketingJourneyEntity> {
    constructor(em: EntityManager) {
        super(em, MarketingJourneyEntity);
    }

    /** How many customers are still going through each send's steps. */
    async runningBySend(sendIds: string[]): Promise<Map<string, number>> {
        if (!sendIds.length) return new Map();
        const rows: { send_id: string; running: string }[] = await this.em
            .getConnection()
            .execute(
                `
                SELECT send_id, count(*) AS running
                FROM marketing_journeys
                WHERE send_id IN (?) AND status = '${J.RUNNING}' AND deleted_at IS NULL
                GROUP BY send_id
                `,
                [sendIds]
            );
        return new Map(rows.map(row => [row.send_id, Number(row.running)]));
    }

    /**
     * Puts customers at the send's first step, due now. A customer already
     * in this send's steps is left where they are.
     */
    async start(
        workspaceId: string,
        sendId: string,
        customerIds: string[],
        now: Date
    ): Promise<void> {
        if (!customerIds.length) return;
        // The driver spreads an array into one value per id, so wrap them
        // in ARRAY[...]: `?::uuid[]` alone breaks for any number of ids.
        await this.em.getConnection().execute(
            `
            INSERT INTO marketing_journeys
                (id, workspace_id, send_id, customer_id, status, path, due_at, started_at, created_at, updated_at, deleted)
            SELECT gen_random_uuid(), ?::uuid, ?::uuid, c.id, '${J.RUNNING}', '[0]'::jsonb, ?, ?, now(), now(), false
            FROM unnest(ARRAY[?]::uuid[]) AS c(id)
            ON CONFLICT (send_id, customer_id) DO NOTHING
            `,
            [workspaceId, sendId, now, now, customerIds]
        );
    }

    /**
     * Takes the customers whose step is due, oldest first. Each is due again
     * after a short lease, so one that a crashed run took is not lost and
     * two runs never take the same one.
     */
    async claimDue(
        now: Date,
        limit: number
    ): Promise<MarketingJourneyEntity[]> {
        const rows: { id: string }[] = await this.em.getConnection().execute(
            `
            UPDATE marketing_journeys SET due_at = ?, updated_at = now()
            WHERE id IN (
                SELECT id FROM marketing_journeys
                WHERE status = '${J.RUNNING}' AND due_at <= ? AND deleted_at IS NULL
                ORDER BY due_at
                LIMIT ?
                FOR UPDATE SKIP LOCKED
            )
            RETURNING id
            `,
            [
                new Date(
                    now.getTime() + MARKETING_JOURNEY_LEASE_MINUTES * 60_000
                ),
                now,
                limit,
            ]
        );
        if (!rows.length) return [];
        return this.em.find(
            MarketingJourneyEntity,
            { id: { $in: rows.map(r => r.id) } },
            { populate: ['send', 'customer'], orderBy: { dueAt: 'asc' } }
        );
    }

    /** The customer moves to the step at `path`, due at `dueAt`. */
    async moveTo(
        id: string,
        path: IMarketingStepPath,
        dueAt: Date
    ): Promise<void> {
        await this.em.nativeUpdate(
            MarketingJourneyEntity,
            { id },
            { path, dueAt }
        );
    }

    /** The customer is through the steps, or left them early. */
    async end(
        id: string,
        stopReason?: ENUM_MARKETING_JOURNEY_STOP
    ): Promise<void> {
        await this.em.nativeUpdate(
            MarketingJourneyEntity,
            { id },
            {
                status: stopReason ? J.STOPPED : J.DONE,
                stopReason: stopReason ?? null,
                dueAt: null,
            }
        );
    }

    /**
     * The customer wrote after one of these steps' messages went out
     * (`MarketingMessageRepository.markReplied` sets it).
     */
    async replied(journeyId: string): Promise<boolean> {
        const [row]: { replied: boolean }[] = await this.em
            .getConnection()
            .execute(
                `
                SELECT EXISTS (
                    SELECT 1 FROM marketing_journeys
                    WHERE id = ?::uuid AND replied_at IS NOT NULL
                ) AS replied
                `,
                [journeyId]
            );
        return !!row?.replied;
    }

    /** A message these steps sent was skipped or failed on its way out. */
    async undelivered(journeyId: string): Promise<boolean> {
        const [row]: { undelivered: boolean }[] = await this.em
            .getConnection()
            .execute(
                `
                SELECT EXISTS (
                    SELECT 1 FROM marketing_messages
                    WHERE journey_id = ?::uuid
                        AND status IN ('${S.SKIPPED}', '${S.FAILED}')
                        AND deleted_at IS NULL
                ) AS undelivered
                `,
                [journeyId]
            );
        return !!row?.undelivered;
    }

    /** The customer placed an order (not cancelled) since `since`. */
    async orderedSince(customerId: string, since: Date): Promise<boolean> {
        const [row]: { ordered: boolean }[] = await this.em
            .getConnection()
            .execute(
                `
                SELECT EXISTS (
                    SELECT 1 FROM orders
                    WHERE customer_id = ?::uuid
                        AND ordered_at >= ?
                        AND status <> '${ENUM_ORDER_STATUS.CANCELLED}'
                        AND deleted_at IS NULL
                ) AS ordered
                `,
                [customerId, since]
            );
        return !!row?.ordered;
    }
}
