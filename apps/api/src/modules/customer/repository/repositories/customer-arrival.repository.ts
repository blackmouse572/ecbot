import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CUSTOMER_ARRIVAL_REPORT_MAX } from '../../constants/customer-arrival.constant';
import { ENUM_CUSTOMER_ARRIVAL_KIND } from '../../enums/customer-arrival.enum';
import {
    ICustomerArrivalDetail,
    ICustomerArrivalKindTotal,
    ICustomerArrivalReportRow,
} from '../../interfaces/customer-arrival.interface';
import { CustomerArrivalEntity } from '../entities/customer-arrival.entity';

/**
 * Each arrival with the customer it belongs to now: the conversation's
 * contact point's customer, or the one it was merged into (a merged customer
 * is soft-deleted, so it is joined anyway). A chat with no customer yet (a
 * widget visitor) stands for itself.
 */
const ARRIVALS_SQL = `
    SELECT ar.kind, ar.key, ar.label, ar.detail, ar.created_at,
        COALESCE(cu.merged_into_customer_id::text, cu.id::text,
            ar.conversation_id::text) AS who
    FROM customer_arrivals ar
    JOIN conversations c ON c.id = ar.conversation_id AND c.deleted_at IS NULL
    LEFT JOIN contact_points cp ON cp.id = c.contact_point_id
    LEFT JOIN customers cu ON cu.id = cp.customer_id
        AND (cu.deleted_at IS NULL OR cu.merged_into_customer_id IS NOT NULL)
    WHERE ar.workspace_id = ? AND ar.deleted_at IS NULL`;

/** Each customer's first arrival ever. */
const FIRSTS_SQL = `
    SELECT DISTINCT ON (who) who, kind, key, created_at
    FROM a ORDER BY who, created_at`;

@Injectable()
export class CustomerArrivalRepository extends DatabaseRepository<CustomerArrivalEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerArrivalEntity);
    }

    /** The newest arrivals of a customer's chats, newest first. */
    async findByCustomer(
        workspaceId: string,
        customerId: string,
        limit: number
    ): Promise<CustomerArrivalEntity[]> {
        return this.find(
            {
                workspace: workspaceId,
                conversation: {
                    deletedAt: null,
                    contactPoint: {
                        $or: [
                            { customer: customerId },
                            { customer: { mergedIntoCustomerId: customerId } },
                        ],
                    },
                },
            },
            { orderBy: { createdAt: 'DESC' }, limit }
        );
    }

    /** The text of the Bài đăng post published as this post on a channel. */
    async postText(
        workspaceId: string,
        remoteId: string
    ): Promise<{ text: string; permalink: string | null } | undefined> {
        const [row]: { text: string; permalink: string | null }[] =
            await this.em.getConnection().execute(
                `
                SELECT p.text, t.permalink
                FROM marketing_post_targets t
                JOIN marketing_posts p ON p.id = t.post_id
                WHERE p.workspace_id = ? AND t.remote_id = ?
                    AND p.deleted_at IS NULL
                LIMIT 1
                `,
                [workspaceId, remoteId]
            );
        return row;
    }

    /**
     * One row per ad, page, post or code with arrivals or purchases in
     * [from, to), most new customers first.
     */
    async report(
        workspaceId: string,
        from: Date,
        to: Date
    ): Promise<ICustomerArrivalReportRow[]> {
        const rows: {
            kind: ENUM_CUSTOMER_ARRIVAL_KIND;
            key: string;
            label: string | null;
            detail: ICustomerArrivalDetail | null;
            last_at: Date;
            conversations: string | number;
            new_customers: string | number;
            purchased: string | number;
        }[] = await this.em.getConnection().execute(
            `
            WITH a AS (${ARRIVALS_SQL}),
            firsts AS (${FIRSTS_SQL}),
            -- Each confirmed order goes to its customer's latest arrival
            -- before it (last touch, like Chiến dịch).
            buys AS (
                SELECT DISTINCT ON (o.id) o.id, l.kind, l.key, l.who
                FROM orders o
                JOIN customers oc ON oc.id = o.customer_id
                JOIN a l ON l.who = COALESCE(oc.merged_into_customer_id, oc.id)::text
                    AND l.created_at <= o.ordered_at
                WHERE o.workspace_id = ? AND o.status = 'CONFIRMED'
                    AND o.deleted_at IS NULL
                    AND o.ordered_at >= ? AND o.ordered_at < ?
                ORDER BY o.id, l.created_at DESC
            ),
            latest AS (
                SELECT DISTINCT ON (kind, key) kind, key, label, detail, created_at
                FROM a ORDER BY kind, key, created_at DESC
            ),
            counts AS (
                SELECT kind, key, COUNT(*) AS conversations FROM a
                WHERE created_at >= ? AND created_at < ? GROUP BY kind, key
            ),
            news AS (
                SELECT kind, key, COUNT(*) AS new_customers FROM firsts
                WHERE created_at >= ? AND created_at < ? GROUP BY kind, key
            ),
            bought AS (
                SELECT kind, key, COUNT(DISTINCT who) AS purchased FROM buys
                GROUP BY kind, key
            )
            SELECT l.kind, l.key, l.label, l.detail, l.created_at AS last_at,
                COALESCE(c.conversations, 0) AS conversations,
                COALESCE(n.new_customers, 0) AS new_customers,
                COALESCE(b.purchased, 0) AS purchased
            FROM latest l
            LEFT JOIN counts c USING (kind, key)
            LEFT JOIN news n USING (kind, key)
            LEFT JOIN bought b USING (kind, key)
            WHERE c.conversations IS NOT NULL OR b.purchased IS NOT NULL
            ORDER BY new_customers DESC, conversations DESC, last_at DESC
            LIMIT ?
            `,
            [
                workspaceId,
                workspaceId,
                from,
                to,
                from,
                to,
                from,
                to,
                CUSTOMER_ARRIVAL_REPORT_MAX,
            ]
        );
        return rows.map(row => ({
            kind: row.kind,
            key: row.key,
            label: row.label,
            detail: row.detail ?? {},
            lastAt: new Date(row.last_at),
            conversations: Number(row.conversations),
            newCustomers: Number(row.new_customers),
            purchased: Number(row.purchased),
        }));
    }

    /** New customers per kind in [from, to) and in the range just before. */
    async kindTotals(
        workspaceId: string,
        from: Date,
        to: Date
    ): Promise<ICustomerArrivalKindTotal[]> {
        const before = new Date(2 * from.getTime() - to.getTime());
        const rows: {
            kind: ENUM_CUSTOMER_ARRIVAL_KIND;
            current: string | number;
            previous: string | number;
        }[] = await this.em.getConnection().execute(
            `
            WITH a AS (${ARRIVALS_SQL}),
            firsts AS (${FIRSTS_SQL})
            SELECT kind,
                COUNT(*) FILTER (WHERE created_at >= ? AND created_at < ?) AS current,
                COUNT(*) FILTER (WHERE created_at >= ? AND created_at < ?) AS previous
            FROM firsts
            WHERE created_at >= ? AND created_at < ?
            GROUP BY kind
            `,
            [workspaceId, from, to, before, from, before, to]
        );
        return rows.map(row => ({
            kind: row.kind,
            newCustomers: Number(row.current),
            previousNewCustomers: Number(row.previous),
        }));
    }
}
