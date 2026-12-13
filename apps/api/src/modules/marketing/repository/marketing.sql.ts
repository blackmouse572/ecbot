import { CUSTOMER_MARKETING_DORMANT_DAYS } from '@app/modules/customer/constants/customer-marketing.constant';
import {
    ENUM_CUSTOMER_JOURNEY_STAGE,
    ENUM_CUSTOMER_MARKETING_PERMISSION,
    ENUM_MARKETING_EVENT_KIND,
} from '@app/modules/customer/enums/customer-marketing.enum';
import { ORDER_LEARNED_CYCLE_MIN_PAIRS } from '@app/modules/order/constants/order.constant';
import {
    MARKETING_OVERVIEW_WEEK_DAYS,
    MARKETING_TODO_CROSS_SELL_FROM_DAYS,
    MARKETING_TODO_CROSS_SELL_TO_DAYS,
    MARKETING_TODO_INTERESTED_ACTIVE_DAYS,
    MARKETING_TODO_REPURCHASE_DUE_SHARE,
    MARKETING_TODO_REPURCHASE_LATE_DAYS,
    MARKETING_TODO_REPURCHASE_SHOP_DEFAULT_DAYS,
    MARKETING_TODO_WIN_BACK_FROM_DAYS,
    MARKETING_TODO_WIN_BACK_TO_DAYS,
} from '../constants/marketing-overview.constant';
import { MARKETING_REPLY_WINDOW_HOURS } from '../constants/marketing-send.constant';
import { ENUM_MARKETING_TODO } from '../enums/marketing-overview.enum';
import { ENUM_MARKETING_AUDIENCE_EXCLUSION as X } from '../enums/marketing-audience.enum';
import { ENUM_MARKETING_MESSAGE_STATUS } from '../enums/marketing-send.enum';

/*
 * SQL shared by Tổng quan and audiences, so a "Việc nên làm" row and its
 * preset audience count the same customers. Every query that uses these
 * defines a `w` CTE with the workspace (`w.ws`) and the clock (`w.now`), and
 * reads customers as `l` from LIVE.
 */

// Every value inlined below is an enum value or a numeric constant, never
// user input; the workspace and the clock are bound through `w`.
export const S = ENUM_CUSTOMER_JOURNEY_STAGE;
export const P = ENUM_CUSTOMER_MARKETING_PERMISSION;
export const K = ENUM_MARKETING_EVENT_KIND;
export const ago = (days: number): string =>
    `w.now - make_interval(days => ${days})`;
export const WEEK_START = ago(MARKETING_OVERVIEW_WEEK_DAYS);
export const BOUGHT = `('${S.BOUGHT_ONCE}', '${S.BOUGHT_REPEAT}')`;

/**
 * A contact point Ecbot can still message: it has a conversation on a page
 * that is still linked. Rows on a page unlinked before 2026-12-04 (when
 * deleting a channel started deleting its conversations) can still exist;
 * they do not count.
 */
export const REACHABLE_CP = `cp.deleted_at IS NULL
    AND EXISTS (
        SELECT 1 FROM conversations conv
        JOIN accounts acc
            ON acc.id = conv.account_id AND acc.deleted_at IS NULL
        WHERE conv.contact_point_id = cp.id AND conv.deleted_at IS NULL
    )`;

/**
 * The shop's repurchase cycle for purchases with no product group: the
 * median days between two confirmed group-less purchases of one customer
 * (gaps under a day left out), once there are enough of them; until then
 * the default. Postgres only runs it where Mua lại reads it.
 */
const SHOP_CYCLE = `shop_cycle AS (
    SELECT CASE
        WHEN count(g.days) >= ${ORDER_LEARNED_CYCLE_MIN_PAIRS}
            THEN round(percentile_cont(0.5) WITHIN GROUP (ORDER BY g.days))
        ELSE ${MARKETING_TODO_REPURCHASE_SHOP_DEFAULT_DAYS}
    END AS days
    FROM (
        SELECT EXTRACT(EPOCH FROM o.ordered_at - lag(o.ordered_at)
            OVER (PARTITION BY o.customer_id ORDER BY o.ordered_at)) / 86400 AS days
        FROM orders o
        CROSS JOIN w
        WHERE o.workspace_id = w.ws
            AND o.status = 'CONFIRMED'
            AND o.deleted_at IS NULL
            AND NOT EXISTS (
                SELECT 1 FROM order_items oi
                WHERE oi.order_id = o.id
                    AND oi.deleted_at IS NULL
                    AND oi.product_group_id IS NOT NULL
            )
    ) g
    WHERE g.days >= 1
)`;

/**
 * Live customers Ecbot can still message, with their state; no state row
 * reads as Mới biết.
 */
export const LIVE = `${SHOP_CYCLE},
live AS (
    SELECT c.id, c.created_at, COALESCE(s.stage, '${S.NEW}') AS stage,
           s.permission, s.permission_until, s.hostile,
           s.last_inbound_at, s.last_order_at
    FROM customers c
    CROSS JOIN w
    LEFT JOIN customer_marketing_states s
        ON s.customer_id = c.id AND s.deleted_at IS NULL
    WHERE c.workspace_id = w.ws
        AND c.deleted_at IS NULL
        AND c.merged_into_customer_id IS NULL
        AND EXISTS (
            SELECT 1 FROM contact_points cp
            WHERE cp.customer_id = c.id AND ${REACHABLE_CP}
        )
)`;

export const DORMANT = `(l.last_inbound_at IS NOT NULL OR l.last_order_at IS NOT NULL)
    AND COALESCE(l.last_inbound_at, '-infinity') < ${ago(CUSTOMER_MARKETING_DORMANT_DAYS)}
    AND COALESCE(l.last_order_at, '-infinity') < ${ago(CUSTOMER_MARKETING_DORMANT_DAYS)}`;

export const PAUSED = `l.permission = '${P.PAUSED}'
    AND (l.permission_until IS NULL OR l.permission_until > w.now)`;

/** Days since a timestamp, as a fraction. */
const ageDays = (column: string): string =>
    `EXTRACT(EPOCH FROM (w.now - ${column})) / 86400`;

/**
 * The customer's last confirmed order joined to its product groups that have
 * a repurchase cycle (`o`, `g`).
 */
const LAST_ORDER_CYCLE_GROUPS = `FROM orders o
    JOIN order_items oi ON oi.order_id = o.id AND oi.deleted_at IS NULL
    JOIN product_groups g ON g.id = oi.product_group_id AND g.deleted_at IS NULL
    WHERE o.customer_id = l.id
        AND o.status = 'CONFIRMED'
        AND o.deleted_at IS NULL
        AND o.ordered_at = l.last_order_at
        AND COALESCE(g.learned_repurchase_days, g.default_repurchase_days) > 0`;

/** One boolean column per "Việc nên làm" row. */
export const TODO_CONDITIONS: Record<ENUM_MARKETING_TODO, string> = {
    [ENUM_MARKETING_TODO.NEW]: `l.created_at >= ${WEEK_START}`,
    [ENUM_MARKETING_TODO.INTERESTED]: `l.stage = '${S.INTERESTED}'
        AND l.last_inbound_at >= ${ago(MARKETING_TODO_INTERESTED_ACTIVE_DAYS)}`,
    [ENUM_MARKETING_TODO.ASKED_PRICE]: `l.stage = '${S.ASKED_PRICE}'
        AND EXISTS (
            SELECT 1 FROM marketing_events e
            WHERE e.customer_id = l.id
                AND e.kind = '${K.INTENT}'
                AND e.new_value = '${S.ASKED_PRICE}'
                AND e.deleted_at IS NULL
                AND e.created_at >= ${WEEK_START}
        )`,
    [ENUM_MARKETING_TODO.CROSS_SELL]: `l.stage = '${S.BOUGHT_ONCE}'
        AND l.last_order_at <= ${ago(MARKETING_TODO_CROSS_SELL_FROM_DAYS)}
        AND l.last_order_at > ${ago(MARKETING_TODO_CROSS_SELL_TO_DAYS)}`,
    [ENUM_MARKETING_TODO.REPURCHASE]: `l.stage IN ${BOUGHT}
        AND (
            EXISTS (
                SELECT 1 ${LAST_ORDER_CYCLE_GROUPS}
                    AND ${ageDays('o.ordered_at')}
                        >= ${MARKETING_TODO_REPURCHASE_DUE_SHARE} * COALESCE(g.learned_repurchase_days, g.default_repurchase_days)
                    AND ${ageDays('o.ordered_at')}
                        < COALESCE(g.learned_repurchase_days, g.default_repurchase_days) + ${MARKETING_TODO_REPURCHASE_LATE_DAYS}
            )
            OR (
                -- No product group on the last purchase: the shop cycle,
                -- learned from the same group-less purchases.
                NOT EXISTS (
                    SELECT 1 FROM orders o
                    JOIN order_items oi ON oi.order_id = o.id AND oi.deleted_at IS NULL
                    WHERE o.customer_id = l.id
                        AND o.status = 'CONFIRMED'
                        AND o.deleted_at IS NULL
                        AND o.ordered_at = l.last_order_at
                        AND oi.product_group_id IS NOT NULL
                )
                AND ${ageDays('l.last_order_at')}
                    >= ${MARKETING_TODO_REPURCHASE_DUE_SHARE} * (SELECT days FROM shop_cycle)
                AND ${ageDays('l.last_order_at')}
                    < (SELECT days FROM shop_cycle) + ${MARKETING_TODO_REPURCHASE_LATE_DAYS}
            )
        )`,
    [ENUM_MARKETING_TODO.WIN_BACK]: `l.stage IN ${BOUGHT}
        AND l.last_order_at <= ${ago(MARKETING_TODO_WIN_BACK_FROM_DAYS)}
        AND l.last_order_at > ${ago(MARKETING_TODO_WIN_BACK_TO_DAYS)}
        AND COALESCE(l.last_inbound_at, '-infinity') < ${ago(MARKETING_TODO_WIN_BACK_FROM_DAYS)}`,
};
/** Groups in the customer's last confirmed order, the one Mua lại is about. */
const LAST_ORDER_GROUPS = `SELECT oi.product_group_id
    FROM orders o
    JOIN order_items oi ON oi.order_id = o.id AND oi.deleted_at IS NULL
    WHERE o.customer_id = l.id
        AND o.status = 'CONFIRMED'
        AND o.deleted_at IS NULL
        AND o.ordered_at = l.last_order_at`;

/** The customer said "Tạm hoãn" to one of these product groups, still in force. */
export const deferredOn = (groups: string): string => `EXISTS (
    SELECT 1 FROM customer_product_reactions r
    WHERE r.customer_id = l.id
        AND r.deleted_at IS NULL
        AND r.until > w.now
        AND r.product_group_id IN (${groups})
)`;

/** Rows about a product group also leave out who deferred that group. */
export const TODO_DEFERRED: Partial<Record<ENUM_MARKETING_TODO, string>> = {
    [ENUM_MARKETING_TODO.REPURCHASE]: deferredOn(LAST_ORDER_GROUPS),
};

export const TODO_KEYS = Object.values(ENUM_MARKETING_TODO);

export const num = (value: unknown): number => Number(value ?? 0);

/*
 * Send rules (#505). They read the workspace's settings from `w`: `w.cap`
 * (offers per 30 days), `w.rest_after`, `w.rest_days`, and `w.today`, the
 * shop's calendar day a send made now goes out on (tomorrow after hours).
 */
const M = ENUM_MARKETING_MESSAGE_STATUS;
const OFFERS = `FROM marketing_messages m
    WHERE m.customer_id = l.id AND m.deleted_at IS NULL`;

/** Already has today's one offer (sent or queued), from any send. */
export const OFFERED_TODAY = `EXISTS (
        SELECT 1 ${OFFERS}
            AND m.status IN ('${M.QUEUED}', '${M.SENT}')
            AND m.send_day = w.today
    )`;

/** Had the most offers allowed in 30 days. */
export const CAPPED = `(
        SELECT COUNT(*) ${OFFERS}
            AND m.status = '${M.SENT}'
            AND m.sent_at > ${ago(30)}
    ) >= w.cap`;

/**
 * Resting: the last `rest_after` offers were all sent after the customer's
 * last message (none answered), and the last one was sent less than
 * 72 hours plus `rest_days` ago.
 */
export const RESTING = `COALESCE((
    SELECT COUNT(*) = w.rest_after
        AND bool_and(r.sent_at > COALESCE(l.last_inbound_at, '-infinity'))
        AND MAX(r.sent_at) > w.now - make_interval(
            days => w.rest_days, hours => ${MARKETING_REPLY_WINDOW_HOURS}
        )
    FROM (
        SELECT m.sent_at,
               ROW_NUMBER() OVER (ORDER BY m.sent_at DESC) AS k
        ${OFFERS} AND m.status = '${M.SENT}'
    ) r
    WHERE r.k <= w.rest_after
), false)`;

/**
 * Why a matching customer is left out of a send, or NULL when it reaches them.
 * One expression for the audience preview and the "Việc nên làm" counts, so a
 * row's number is the reach its send shows (#MKT-C06). `deferred` names the
 * product groups a preset row is about, when it has any.
 */
export const sendExclusionReason = (deferred?: string): string => `CASE
        WHEN l.permission = '${P.STOPPED}' THEN '${X.STOPPED}'
        WHEN l.hostile THEN '${X.HOSTILE}'
        WHEN ${PAUSED} THEN '${X.PAUSED}'
        ${deferred ? `WHEN ${deferred} THEN '${X.DEFERRED}'` : ''}
        WHEN ${OFFERED_TODAY} THEN '${X.OFFERED_TODAY}'
        WHEN ${CAPPED} THEN '${X.CAPPED}'
        WHEN ${RESTING} THEN '${X.RESTING}'
    END`;
