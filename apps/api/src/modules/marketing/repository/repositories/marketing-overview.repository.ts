import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';
import { ENUM_ORDER_STATUS } from '@app/modules/order/enums/order.enum';
import { ENUM_MESSAGE_DIRECTION } from '@app/modules/conversation/enums/message.enum';
import {
    ABANDONED_INTENT_REASON_PREFIX,
    ENUM_FOLLOWUP_SKIP_REASON,
    ENUM_FOLLOWUP_STATUS,
} from '@app/modules/platform/constants/followup.constant';
import { CustomerEntity } from '@app/modules/customer/repository/entities/customer.entity';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { MARKETING_OVERVIEW_MAX_MOVES } from '../../constants/marketing-overview.constant';
import { MARKETING_ORDER_WINDOW_DAYS } from '../../constants/marketing-send.constant';
import { ENUM_MARKETING_MESSAGE_STATUS } from '../../enums/marketing-send.enum';
import { ENUM_MARKETING_TODO } from '../../enums/marketing-overview.enum';
import { ENUM_MARKETING_POST_STATUS } from '../../enums/marketing-post.enum';
import {
    IMarketingOverviewFunnelRow,
    IMarketingOverviewMoveRow,
    IMarketingOverviewNowRow,
    IMarketingOverviewNudgesRow,
    IMarketingOverviewOptOutRow,
    IMarketingOverviewResultsRow,
    IMarketingOverviewStageRow,
    IMarketingOverviewWindow,
} from '../../interfaces/marketing-overview.interface';
import {
    DORMANT,
    K,
    LIVE,
    P,
    PAUSED,
    S,
    TODO_CONDITIONS,
    TODO_DEFERRED,
    TODO_KEYS,
    num,
    sendExclusionReason,
} from '../marketing.sql';

const WINDOW = `w AS (SELECT ?::uuid AS ws, ?::timestamptz AS now, ?::int AS days,
    ?::date AS today, ?::int AS cap, ?::int AS rest_after, ?::int AS rest_days)`;
const windowParams = (w: IMarketingOverviewWindow): unknown[] => [
    w.workspaceId,
    w.now.toISOString(),
    w.days,
    w.today,
    w.rules.maxPer30Days,
    w.rules.restAfter,
    w.rules.restDays,
];
/** Start of the chosen range ("so với 7 / 30 / 90 ngày trước"). */
/**
 * A fired nudge counts as "Không cần nhắc nữa" when the customer wrote
 * first, or no longer takes messages we start (dừng, Khó chịu, Tạm ngưng).
 */
const NUDGE_NOT_NEEDED_SQL = [
    ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_REPLIED,
    ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_STOPPED,
    ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_HOSTILE,
    ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_PAUSED,
]
    .map(reason => `'${reason}'`)
    .join(', ');

const PERIOD_START = `w.now - make_interval(days => w.days)`;

/**
 * Each customer's stage at the start of the range: the stage before their
 * first move since then, or today's stage when they did not move. Customers
 * who arrived within the range had none (NULL). A first event with no old value is a customer
 * without a state row, which reads as Mới biết.
 */
const WAS = `${LIVE},
first_move AS (
    SELECT DISTINCT ON (e.customer_id) e.customer_id, e.old_value
    FROM marketing_events e
    CROSS JOIN w
    WHERE e.workspace_id = w.ws
        AND e.kind = '${K.STAGE}'
        AND e.deleted_at IS NULL
        AND e.created_at >= ${PERIOD_START}
    ORDER BY e.customer_id, e.created_at, e.id
),
was AS (
    SELECT l.id, l.stage AS now_stage,
           CASE
               WHEN l.created_at >= ${PERIOD_START} THEN NULL
               WHEN f.customer_id IS NOT NULL
                   THEN COALESCE(f.old_value, '${S.NEW}')
               ELSE l.stage
           END AS then_stage
    FROM live l
    CROSS JOIN w
    LEFT JOIN first_move f ON f.customer_id = l.id
)`;

const col = (key: ENUM_MARKETING_TODO): string => `t_${key.toLowerCase()}`;

/**
 * Tổng quan numbers: group-bys over customers, their marketing state, stage
 * events and orders. Raw SQL, like the dashboard analytics.
 */
@Injectable()
export class MarketingOverviewRepository extends DatabaseRepository<CustomerEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerEntity);
    }

    private run(
        sql: string,
        params: unknown[]
    ): Promise<Record<string, unknown>[]> {
        return this.em.getConnection().execute(sql, params);
    }

    /** Customers per stage now and at the start of the range. */
    async stageCounts(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewStageRow[]> {
        const rows = await this.run(
            `WITH ${WINDOW}, ${WAS}
            SELECT stage, SUM(cur) AS current, SUM(prev) AS previous
            FROM (
                SELECT now_stage AS stage, 1 AS cur, 0 AS prev FROM was
                UNION ALL
                SELECT then_stage, 0, 1 FROM was WHERE then_stage IS NOT NULL
            ) x
            GROUP BY stage`,
            windowParams(w)
        );
        return rows.map(row => ({
            stage: row.stage as ENUM_CUSTOMER_JOURNEY_STAGE,
            current: num(row.current),
            previous: num(row.previous),
        }));
    }

    /** Moves within the range, from the stage then to the stage now. */
    async moves(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewMoveRow[]> {
        const rows = await this.run(
            `WITH ${WINDOW}, ${WAS}
            SELECT COALESCE(then_stage, '${S.NEW}') AS from_stage,
                   now_stage AS to_stage,
                   COUNT(*) AS n
            FROM was
            WHERE COALESCE(then_stage, '${S.NEW}') <> now_stage
            GROUP BY 1, 2
            ORDER BY n DESC, 1, 2
            LIMIT ${MARKETING_OVERVIEW_MAX_MOVES}`,
            windowParams(w)
        );
        return rows.map(row => ({
            from: row.from_stage as ENUM_CUSTOMER_JOURNEY_STAGE,
            to: row.to_stage as ENUM_CUSTOMER_JOURNEY_STAGE,
            count: num(row.n),
        }));
    }

    /** Customers per stage now, by the channel they first wrote from. */
    async funnel(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewFunnelRow[]> {
        const rows = await this.run(
            `WITH ${WINDOW}, ${LIVE}
            SELECT fp.platform, l.stage, COUNT(*) AS n
            FROM live l
            JOIN LATERAL (
                SELECT cp.platform
                FROM contact_points cp
                WHERE cp.customer_id = l.id AND cp.deleted_at IS NULL
                ORDER BY cp.created_at
                LIMIT 1
            ) fp ON true
            GROUP BY fp.platform, l.stage`,
            windowParams(w)
        );
        return rows.map(row => ({
            platform: row.platform as IMarketingOverviewFunnelRow['platform'],
            stage: row.stage as ENUM_CUSTOMER_JOURNEY_STAGE,
            count: num(row.n),
        }));
    }

    /** Totals, Lâu không nhắn, paused, and the "Việc nên làm" rows. */
    async now(w: IMarketingOverviewWindow): Promise<IMarketingOverviewNowRow> {
        // Each row counts the customers the send would reach. The send-off
        // reasons (opted out, paused, upset, already offered today, capped,
        // resting) come from the same expression the audience preview uses, so
        // a row's number is exactly the reach its send shows (#MKT-C06).
        const flags = TODO_KEYS.flatMap(key => [
            `COALESCE(${TODO_CONDITIONS[key]}, false) AS ${col(key)}`,
            ...(TODO_DEFERRED[key]
                ? [`COALESCE(${TODO_DEFERRED[key]}, false) AS ${col(key)}_d`]
                : []),
        ]).join(',\n');
        const reached = (key: ENUM_MARKETING_TODO): string =>
            `(${col(key)} AND off_reason IS NULL${
                TODO_DEFERRED[key] ? ` AND NOT ${col(key)}_d` : ''
            })`;
        const leftOut = (key: ENUM_MARKETING_TODO): string =>
            `(${col(key)} AND ${
                TODO_DEFERRED[key]
                    ? `(off_reason IS NOT NULL OR ${col(key)}_d)`
                    : 'off_reason IS NOT NULL'
            })`;
        const counts = TODO_KEYS.map(
            key => `COUNT(*) FILTER (WHERE ${reached(key)}) AS ${col(key)}_n,
                COUNT(*) FILTER (WHERE ${leftOut(key)}) AS ${col(key)}_x`
        ).join(',\n');
        const any = TODO_KEYS.map(col).join(' OR ');
        const anyReached = TODO_KEYS.map(reached).join(' OR ');
        const [row] = await this.run(
            `WITH ${WINDOW}, ${LIVE},
            flagged AS (
                SELECT COALESCE(${DORMANT}, false) AS dormant,
                       COALESCE(${PAUSED}, false) AS paused,
                       (${sendExclusionReason()}) AS off_reason,
                       ${flags}
                FROM live l
                CROSS JOIN w
            )
            SELECT COUNT(*) AS total,
                   COUNT(*) FILTER (WHERE dormant) AS dormant,
                   COUNT(*) FILTER (WHERE paused) AS paused,
                   ${counts},
                   COUNT(*) FILTER (WHERE ${anyReached}) AS any_n,
                   COUNT(*) FILTER (
                       WHERE (${any}) AND NOT (${anyReached})
                   ) AS any_x
            FROM flagged`,
            windowParams(w)
        );
        const todos = Object.fromEntries(
            TODO_KEYS.map(key => [
                key,
                {
                    count: num(row?.[`${col(key)}_n`]),
                    excluded: num(row?.[`${col(key)}_x`]),
                },
            ])
        ) as IMarketingOverviewNowRow['todos'];
        return {
            total: num(row?.total),
            dormant: num(row?.dormant),
            paused: num(row?.paused),
            todos,
            todoTotal: { count: num(row?.any_n), excluded: num(row?.any_x) },
        };
    }

    /** Customers who opted out within the range, and in the range before. */
    async optOuts(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewOptOutRow> {
        const [row] = await this.run(
            `WITH ${WINDOW}
            SELECT COUNT(DISTINCT e.customer_id) FILTER (
                       WHERE e.created_at >= ${PERIOD_START}
                   ) AS current,
                   COUNT(DISTINCT e.customer_id) FILTER (
                       WHERE e.created_at < ${PERIOD_START}
                   ) AS previous
            FROM marketing_events e
            CROSS JOIN w
            JOIN customers c ON c.id = e.customer_id
            WHERE e.workspace_id = w.ws
                AND e.kind = '${K.PERMISSION}'
                AND e.new_value = '${P.STOPPED}'
                AND e.deleted_at IS NULL
                AND e.created_at >= w.now - make_interval(days => w.days * 2)
                AND e.created_at <= w.now
                AND c.deleted_at IS NULL`,
            windowParams(w)
        );
        return { current: num(row?.current), previous: num(row?.previous) };
    }

    /** Bài đã đăng: posts that went out within the range, and the range before. */
    async published(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewOptOutRow> {
        const [row] = await this.run(
            `WITH ${WINDOW}
            SELECT COUNT(*) FILTER (
                       WHERE p.published_at >= ${PERIOD_START}
                   ) AS current,
                   COUNT(*) FILTER (
                       WHERE p.published_at < ${PERIOD_START}
                   ) AS previous
            FROM marketing_posts p
            CROSS JOIN w
            WHERE p.workspace_id = w.ws
                AND p.status = '${ENUM_MARKETING_POST_STATUS.PUBLISHED}'
                AND p.deleted_at IS NULL
                AND p.published_at >= w.now - make_interval(days => w.days * 2)
                AND p.published_at <= w.now`,
            windowParams(w)
        );
        return { current: num(row?.current), previous: num(row?.previous) };
    }

    /**
     * Offers sent and replied to within the range and the range before, by
     * when they went out, and confirmed orders placed within
     * MARKETING_ORDER_WINDOW_DAYS of an offer to the same customer.
     */
    async results(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewResultsRow> {
        const SENT = ENUM_MARKETING_MESSAGE_STATUS.SENT;
        const [row] = await this.run(
            `WITH ${WINDOW},
            m AS (
                SELECT m.sent_at, m.replied_at
                FROM marketing_messages m
                CROSS JOIN w
                WHERE m.workspace_id = w.ws
                    AND m.status = '${SENT}'
                    AND m.deleted_at IS NULL
                    AND m.sent_at >= w.now - make_interval(days => w.days * 2)
                    AND m.sent_at <= w.now
            ),
            o AS (
                SELECT o.ordered_at
                FROM orders o
                CROSS JOIN w
                WHERE o.workspace_id = w.ws
                    AND o.status = '${ENUM_ORDER_STATUS.CONFIRMED}'
                    AND o.deleted_at IS NULL
                    AND o.ordered_at >= w.now - make_interval(days => w.days * 2)
                    AND o.ordered_at <= w.now
                    AND EXISTS (
                        SELECT 1 FROM marketing_messages mm
                        WHERE mm.customer_id = o.customer_id
                            AND mm.status = '${SENT}'
                            AND mm.deleted_at IS NULL
                            AND mm.sent_at <= o.ordered_at
                            AND mm.sent_at > o.ordered_at - make_interval(days => ?)
                    )
            )
            SELECT
                (SELECT COUNT(*) FROM m, w WHERE m.sent_at >= ${PERIOD_START}) AS sent,
                (SELECT COUNT(*) FROM m, w WHERE m.sent_at < ${PERIOD_START}) AS sent_prev,
                (SELECT COUNT(*) FROM m, w WHERE m.sent_at >= ${PERIOD_START}
                    AND m.replied_at IS NOT NULL) AS replied,
                (SELECT COUNT(*) FROM m, w WHERE m.sent_at < ${PERIOD_START}
                    AND m.replied_at IS NOT NULL) AS replied_prev,
                (SELECT COUNT(*) FROM o, w WHERE o.ordered_at >= ${PERIOD_START}) AS orders,
                (SELECT COUNT(*) FROM o, w WHERE o.ordered_at < ${PERIOD_START}) AS orders_prev`,
            [...windowParams(w), MARKETING_ORDER_WINDOW_DAYS]
        );
        const pair = (current: string, previous: string) => ({
            current: num(row?.[current]),
            previous: num(row?.[previous]),
        });
        return {
            sent: pair('sent', 'sent_prev'),
            replied: pair('replied', 'replied_prev'),
            orders: pair('orders', 'orders_prev'),
        };
    }

    /**
     * The "asked price, didn't buy" nudges that went out (a bot message
     * between the planned time and when it finished), were answered within
     * 24 hours, or led to a confirmed order within
     * MARKETING_ORDER_WINDOW_DAYS; and those dropped because the customer
     * wrote first or the bot found nothing to say.
     */
    async nudges(
        w: IMarketingOverviewWindow
    ): Promise<IMarketingOverviewNudgesRow> {
        const IN = ENUM_MESSAGE_DIRECTION.INBOUND;
        const OUT = ENUM_MESSAGE_DIRECTION.OUTBOUND;
        const [row] = await this.run(
            `WITH ${WINDOW},
            f AS (
                SELECT f.status, f.outcome_reason, f.fired_at,
                       f.conversation_id, cp.customer_id,
                       EXISTS (
                           SELECT 1 FROM messages m
                           WHERE m.conversation_id = f.conversation_id
                               AND m.direction = '${OUT}'
                               AND m.deleted_at IS NULL
                               AND m.date_sent >= f.scheduled_at - interval '1 minute'
                               AND m.date_sent <= f.fired_at + interval '1 minute'
                       ) AS sent
                FROM followups f
                CROSS JOIN w
                JOIN chatbots cb ON cb.id = f.chatbot_id
                JOIN conversations c ON c.id = f.conversation_id
                LEFT JOIN contact_points cp ON cp.id = c.contact_point_id
                WHERE cb.workspace_id = w.ws
                    AND f.reason LIKE '${ABANDONED_INTENT_REASON_PREFIX}:%'
                    AND f.deleted_at IS NULL
                    AND f.fired_at >= w.now - make_interval(days => w.days * 2)
                    AND f.fired_at <= w.now
            ),
            r AS (
                SELECT f.fired_at >= ${PERIOD_START} AS cur,
                    f.status = '${ENUM_FOLLOWUP_STATUS.COMPLETED}' AND f.sent AS delivered,
                    (f.status = '${ENUM_FOLLOWUP_STATUS.SKIPPED}'
                        AND f.outcome_reason IN (${NUDGE_NOT_NEEDED_SQL}))
                    OR (f.status = '${ENUM_FOLLOWUP_STATUS.COMPLETED}' AND NOT f.sent)
                        AS not_needed,
                    EXISTS (
                        SELECT 1 FROM messages m
                        WHERE m.conversation_id = f.conversation_id
                            AND m.direction = '${IN}'
                            AND m.deleted_at IS NULL
                            AND m.date_sent > f.fired_at
                            AND m.date_sent <= f.fired_at + interval '24 hours'
                    ) AS replied,
                    EXISTS (
                        SELECT 1 FROM orders o
                        WHERE o.customer_id = f.customer_id
                            AND o.status = '${ENUM_ORDER_STATUS.CONFIRMED}'
                            AND o.deleted_at IS NULL
                            AND o.ordered_at > f.fired_at
                            AND o.ordered_at <= f.fired_at + make_interval(days => ?)
                    ) AS ordered
                FROM f, w
            )
            SELECT
                EXISTS (
                    SELECT 1 FROM chatbots cb, w
                    WHERE cb.workspace_id = w.ws
                        AND cb.abandoned_intent_followup
                        AND cb.deleted_at IS NULL
                ) AS enabled,
                COUNT(*) FILTER (WHERE delivered AND cur) AS sent,
                COUNT(*) FILTER (WHERE delivered AND NOT cur) AS sent_prev,
                COUNT(*) FILTER (WHERE delivered AND replied AND cur) AS replied,
                COUNT(*) FILTER (WHERE delivered AND replied AND NOT cur) AS replied_prev,
                COUNT(*) FILTER (WHERE delivered AND ordered AND cur) AS orders,
                COUNT(*) FILTER (WHERE delivered AND ordered AND NOT cur) AS orders_prev,
                COUNT(*) FILTER (WHERE not_needed AND cur) AS not_needed,
                COUNT(*) FILTER (WHERE not_needed AND NOT cur) AS not_needed_prev
            FROM r`,
            [...windowParams(w), MARKETING_ORDER_WINDOW_DAYS]
        );
        const pair = (current: string, previous: string) => ({
            current: num(row?.[current]),
            previous: num(row?.[previous]),
        });
        return {
            enabled: row?.enabled === true,
            sent: pair('sent', 'sent_prev'),
            replied: pair('replied', 'replied_prev'),
            orders: pair('orders', 'orders_prev'),
            notNeeded: pair('not_needed', 'not_needed_prev'),
        };
    }
}
