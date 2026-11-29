import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { CustomerEntity } from '@app/modules/customer/repository/entities/customer.entity';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_MARKETING_MESSAGE_STATUS as M } from '../../enums/marketing-send.enum';
import {
    ENUM_MARKETING_AUDIENCE_EXCLUSION as X,
    ENUM_MARKETING_AUDIENCE_FIELD as F,
    ENUM_MARKETING_AUDIENCE_MATCH,
    ENUM_MARKETING_AUDIENCE_OPERATOR as O,
} from '../../enums/marketing-audience.enum';
import {
    IMarketingAudience,
    IMarketingAudienceCondition,
    IMarketingAudienceCustomerFilter,
    IMarketingAudienceWindow,
    IMarketingAudiencePreviewRow,
    IMarketingSql,
} from '../../interfaces/marketing-audience.interface';
import {
    CAPPED,
    OFFERED_TODAY,
    K,
    LIVE,
    P,
    PAUSED,
    REACHABLE_CP,
    RESTING,
    S,
    TODO_CONDITIONS,
    TODO_DEFERRED,
    deferredOn,
    num,
} from '../marketing.sql';

// Condition values are always bound through `?`; only enum values and
// column names are inlined. The send rules ride along for OFFERED_TODAY, CAPPED and RESTING.
const WINDOW = `w AS (
    SELECT ?::uuid AS ws, ?::timestamptz AS now, ?::date AS today,
           ?::int AS cap, ?::int AS rest_after, ?::int AS rest_days
)`;

const windowParams = (w: IMarketingAudienceWindow): unknown[] => [
    w.workspaceId,
    w.now.toISOString(),
    w.today,
    w.rules.maxPer30Days,
    w.rules.restAfter,
    w.rules.restDays,
];

const CONFIRMED_ORDERS = `FROM orders o
    WHERE o.customer_id = l.id
        AND o.status = 'CONFIRMED'
        AND o.deleted_at IS NULL`;

const LAST_PRICE_QUESTION = `(
    SELECT MAX(e.created_at) FROM marketing_events e
    WHERE e.customer_id = l.id
        AND e.kind = '${K.INTENT}'
        AND e.new_value = '${S.ASKED_PRICE}'
        AND e.deleted_at IS NULL
)`;

const ORDERED_AFTER_PRICE = `EXISTS (
    SELECT 1 ${CONFIRMED_ORDERS} AND o.ordered_at > ${LAST_PRICE_QUESTION}
)`;

/** Before the first recorded message, a customer's first contact counts. */
const LAST_MESSAGE = `COALESCE(l.last_inbound_at, l.created_at)`;

const notIf = (operator: O, sql: string): string =>
    operator === O.NOT_IN ? `NOT ${sql}` : sql;

const compare = (operator: O): string => (operator === O.AT_MOST ? '<=' : '>=');

/** One condition as a boolean SQL expression over `l` and `w`. */
/** The customer has a conversation on one of these pages (accounts). */
const wroteTo = (customer: string, accounts: string) => `EXISTS (
    SELECT 1 FROM conversations conv
    JOIN contact_points cp ON cp.id = conv.contact_point_id
    WHERE cp.customer_id = ${customer}
        AND conv.deleted_at IS NULL
        AND conv.account_id IN ${accounts}
)`;

const conditionSql = (c: IMarketingAudienceCondition): IMarketingSql => {
    const values = c.values ?? [];

    switch (c.field) {
        case F.STAGE:
            return {
                sql: `l.stage ${c.operator === O.NOT_IN ? 'NOT IN' : 'IN'} (?)`,
                params: [values],
            };
        case F.PRODUCT_GROUP_ASKED:
            return {
                sql: `EXISTS (
                    SELECT 1 FROM marketing_events e
                    WHERE e.customer_id = l.id
                        AND e.kind = '${K.INTENT}'
                        AND e.deleted_at IS NULL
                        AND e.product_group_id IN (?)
                )`,
                params: [values],
            };
        case F.PRODUCT_GROUP_BOUGHT:
            return {
                sql: `EXISTS (
                    SELECT 1 FROM orders o
                    JOIN order_items oi
                        ON oi.order_id = o.id AND oi.deleted_at IS NULL
                    WHERE o.customer_id = l.id
                        AND o.status = 'CONFIRMED'
                        AND o.deleted_at IS NULL
                        AND oi.product_group_id IN (?)
                )`,
                params: [values],
            };
        case F.LAST_MESSAGE:
            return {
                sql:
                    c.operator === O.WITHIN_DAYS
                        ? `${LAST_MESSAGE} >= w.now - make_interval(days => ?)`
                        : `${LAST_MESSAGE} < w.now - make_interval(days => ?)`,
                params: [c.number],
            };
        case F.ORDERED_AFTER_PRICE:
            return {
                sql:
                    c.operator === O.YES
                        ? ORDERED_AFTER_PRICE
                        : `${LAST_PRICE_QUESTION} IS NOT NULL AND NOT ${ORDERED_AFTER_PRICE}`,
                params: [],
            };
        case F.ORDER_COUNT:
            return {
                sql: `(SELECT COUNT(*) ${CONFIRMED_ORDERS}) ${compare(c.operator)} ?`,
                params: [c.number],
            };
        case F.TOTAL_SPEND:
            return {
                sql: `(SELECT COALESCE(SUM(o.total), 0) ${CONFIRMED_ORDERS}) ${compare(c.operator)} ?`,
                params: [c.number],
            };
        case F.LABEL:
            return {
                sql: notIf(
                    c.operator,
                    `EXISTS (
                        SELECT 1 FROM customer_tag_assignments a
                        WHERE a.customer_id = l.id
                            AND a.deleted_at IS NULL
                            AND a.tag_id IN (?)
                    )`
                ),
                params: [values],
            };
        case F.CHANNEL:
            return {
                sql: notIf(
                    c.operator,
                    `EXISTS (
                        SELECT 1 FROM contact_points cp
                        WHERE cp.customer_id = l.id
                            AND ${REACHABLE_CP}
                            AND cp.platform IN (?)
                    )`
                ),
                params: [values],
            };
        // A page of another workspace has none of this one's conversations.
        case F.PAGE:
            return {
                sql: notIf(c.operator, wroteTo('l.id', '(?)')),
                params: [values],
            };
    }
};

/** Who matches, and which product groups the audience is about. */
const audienceSql = (
    audience: IMarketingAudience
): { match: IMarketingSql; deferred?: IMarketingSql } => {
    if ('preset' in audience) {
        const deferred = TODO_DEFERRED[audience.preset];
        return {
            match: {
                sql: `COALESCE(${TODO_CONDITIONS[audience.preset]}, false)`,
                params: [],
            },
            deferred: deferred ? { sql: deferred, params: [] } : undefined,
        };
    }
    const parts = audience.conditions.map(conditionSql);
    const join =
        audience.match === ENUM_MARKETING_AUDIENCE_MATCH.ANY ? ' OR ' : ' AND ';
    const groups = audience.conditions
        .filter(
            c =>
                c.field === F.PRODUCT_GROUP_ASKED ||
                c.field === F.PRODUCT_GROUP_BOUGHT
        )
        .flatMap(c => c.values ?? []);
    return {
        match: {
            sql: `COALESCE(${parts.map(p => `(${p.sql})`).join(join)}, false)`,
            params: parts.flatMap(p => p.params),
        },
        deferred: groups.length
            ? { sql: deferredOn('?'), params: [groups] }
            : undefined,
    };
};

/**
 * The matching customers with the reason each one is left out (NULL when
 * the audience reaches them), as the `picked` CTE. Customers the shop
 * unticked are not picked at all; with `onlyCustomerIds`, only those are.
 * Placeholders run in text order: the window, the deferral groups, the
 * conditions, the unticked ids, then the only ids.
 */
const picked = (audience: IMarketingAudience): IMarketingSql => {
    const { match, deferred } = audienceSql(audience);
    const unticked = audience.excludedCustomerIds ?? [];
    const only = audience.onlyCustomerIds;
    const sql = `${LIVE},
    picked AS (
        SELECT l.id, ${LAST_MESSAGE} AS last_message,
               CASE
                   WHEN l.permission = '${P.STOPPED}' THEN '${X.STOPPED}'
                   WHEN l.hostile THEN '${X.HOSTILE}'
                   WHEN ${PAUSED} THEN '${X.PAUSED}'
                   ${deferred ? `WHEN ${deferred.sql} THEN '${X.DEFERRED}'` : ''}
                   WHEN ${OFFERED_TODAY} THEN '${X.OFFERED_TODAY}'
                   WHEN ${CAPPED} THEN '${X.CAPPED}'
                   WHEN ${RESTING} THEN '${X.RESTING}'
               END AS reason
        FROM live l
        CROSS JOIN w
        WHERE ${match.sql}
            ${unticked.length ? 'AND l.id NOT IN (?)' : ''}
            ${only ? (only.length ? 'AND l.id IN (?)' : 'AND false') : ''}
    )`;
    return {
        sql,
        params: [
            ...(deferred?.params ?? []),
            ...match.params,
            ...(unticked.length ? [unticked] : []),
            ...(only?.length ? [only] : []),
        ],
    };
};

const LIKE_SPECIAL = /[\\%_]/g;

/** Narrows `picked` to one channel or page and a name, for the customer list. */
const narrowed = (filter: IMarketingAudienceCustomerFilter): IMarketingSql => {
    const parts: IMarketingSql[] = [];

    if (filter.accountId) {
        parts.push({
            sql: wroteTo('picked.id', '(?::uuid)'),
            params: [filter.accountId],
        });
    }

    if (filter.platform) {
        parts.push({
            sql: `EXISTS (
                SELECT 1 FROM contact_points cp
                WHERE cp.customer_id = picked.id
                    AND ${REACHABLE_CP}
                    AND cp.platform = ?
            )`,
            params: [filter.platform],
        });
    }
    const search = filter.search?.trim();
    if (search) {
        parts.push({
            sql: `EXISTS (
                SELECT 1 FROM customers c
                WHERE c.id = picked.id AND c.name ILIKE ?
            )`,
            params: [`%${search.replace(LIKE_SPECIAL, m => `\\${m}`)}%`],
        });
    }

    return {
        sql: parts.map(p => `AND ${p.sql}`).join(' '),
        params: parts.flatMap(p => p.params),
    };
};

/** Audiences (#504): who a set of conditions or a preset reaches. */
@Injectable()
export class MarketingAudienceRepository extends DatabaseRepository<CustomerEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerEntity);
    }

    private run(
        sql: string,
        params: unknown[]
    ): Promise<Record<string, unknown>[]> {
        return this.em.getConnection().execute(sql, params);
    }

    /** Matching customers by exclusion reason, and reached ones by channel and page. */
    async preview(
        w: IMarketingAudienceWindow,
        audience: IMarketingAudience
    ): Promise<IMarketingAudiencePreviewRow> {
        const window = windowParams(w);
        const p = picked(audience);

        const [reasons, channels, pages] = await Promise.all([
            this.run(
                `WITH ${WINDOW}, ${p.sql}
                SELECT reason, COUNT(*) AS n FROM picked GROUP BY reason`,
                [...window, ...p.params]
            ),
            this.run(
                `WITH ${WINDOW}, ${p.sql}
                SELECT cp.platform, COUNT(DISTINCT p.id) AS n
                FROM picked p
                JOIN contact_points cp ON cp.customer_id = p.id
                WHERE p.reason IS NULL AND ${REACHABLE_CP}
                GROUP BY cp.platform
                ORDER BY n DESC, cp.platform`,
                [...window, ...p.params]
            ),
            this.run(
                `WITH ${WINDOW}, ${p.sql}
                SELECT a.id, a.name, a.type, COUNT(DISTINCT p.id) AS n
                FROM picked p
                JOIN contact_points cp
                    ON cp.customer_id = p.id AND cp.deleted_at IS NULL
                JOIN conversations conv
                    ON conv.contact_point_id = cp.id
                    AND conv.deleted_at IS NULL
                JOIN accounts a
                    ON a.id = conv.account_id AND a.deleted_at IS NULL
                WHERE p.reason IS NULL
                GROUP BY a.id, a.name, a.type
                ORDER BY n DESC, a.name`,
                [...window, ...p.params]
            ),
        ]);

        return {
            reasons: reasons.map(row => ({
                reason: (row.reason as X | null) ?? null,
                count: num(row.n),
            })),
            channels: channels.map(row => ({
                platform: row.platform as ENUM_ACCOUNT_TYPE,
                count: num(row.n),
            })),
            pages: pages.map(row => ({
                accountId: row.id as string,
                name: row.name as string,
                platform: row.type as ENUM_ACCOUNT_TYPE,
                count: num(row.n),
            })),
        };
    }

    /** One page of reached customers, latest message first, and their total. */
    async reached(
        w: IMarketingAudienceWindow,
        audience: IMarketingAudience,
        limit: number,
        offset: number,
        notReachedBy?: string,
        filter: IMarketingAudienceCustomerFilter = {}
    ): Promise<{ ids: string[]; total: number }> {
        const window = windowParams(w);
        const p = picked(audience);
        const only = narrowed(filter);
        // An AUTO send's daily run: who this send already queued or sent
        // to is left out here, not after reading every page.
        const fresh = notReachedBy
            ? {
                  sql: `AND NOT EXISTS (
                    SELECT 1 FROM marketing_messages mm
                    WHERE mm.send_id = ?::uuid
                        AND mm.customer_id = picked.id
                        AND mm.status IN ('${M.QUEUED}', '${M.SENT}')
                )`,
                  params: [notReachedBy],
              }
            : { sql: '', params: [] };
        const [rows, [count]] = await Promise.all([
            this.run(
                `WITH ${WINDOW}, ${p.sql}
                SELECT id FROM picked
                WHERE reason IS NULL ${fresh.sql} ${only.sql}
                ORDER BY last_message DESC, id
                LIMIT ? OFFSET ?`,
                [
                    ...window,
                    ...p.params,
                    ...fresh.params,
                    ...only.params,
                    limit,
                    offset,
                ]
            ),
            this.run(
                `WITH ${WINDOW}, ${p.sql}
                SELECT COUNT(*) AS n FROM picked
                WHERE reason IS NULL ${fresh.sql} ${only.sql}`,
                [...window, ...p.params, ...fresh.params, ...only.params]
            ),
        ]);
        return {
            ids: rows.map(row => row.id as string),
            total: num(count?.n),
        };
    }
}
