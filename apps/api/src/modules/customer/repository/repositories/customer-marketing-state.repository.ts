import { ENUM_MARKETING_MESSAGE_STATUS } from '@app/modules/marketing/enums/marketing-send.enum';
import { ENUM_FOLLOWUP_STATUS } from '@app/modules/platform/constants/followup.constant';
import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager, QBFilterQuery } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CUSTOMER_MARKETING_DORMANT_DAYS } from '../../constants/customer-marketing.constant';
import {
    ENUM_CUSTOMER_JOURNEY_STAGE,
    ENUM_CUSTOMER_MARKETING_PERMISSION,
    ENUM_MARKETING_EVENT_KIND,
} from '../../enums/customer-marketing.enum';
import { ICustomerMarketingListFilter } from '../../interfaces/customer-marketing.interface';
import { ITrackedLinkStats } from '../../interfaces/tracked-link.interface';
import { CustomerMarketingStateEntity } from '../entities/customer-marketing-state.entity';
import { CustomerTableName } from '../entities/customer.entity';
import { MarketingEventTableName } from '../entities/marketing-event.entity';
import { TrackedLinkTableName } from '../entities/tracked-link.entity';

const DAY_MS = 86_400_000;

@Injectable()
export class CustomerMarketingStateRepository extends DatabaseRepository<CustomerMarketingStateEntity> {
    constructor(em: EntityManager) {
        super(em, CustomerMarketingStateEntity);
    }

    findByCustomer(
        customerId: string,
        em?: EntityManager
    ): Promise<CustomerMarketingStateEntity | null> {
        return (em ?? this.em).findOne(CustomerMarketingStateEntity, {
            customer: customerId,
        });
    }

    /**
     * Customers at Hỏi giá (asked a price, have not bought) who wrote since
     * `since`: the dashboard's "Khách hỏi giá, chưa chốt".
     */
    async countRecentPriceAsks(
        workspaceId: string,
        since: Date
    ): Promise<number> {
        return this.getTotal({
            workspace: workspaceId,
            stage: ENUM_CUSTOMER_JOURNEY_STAGE.ASKED_PRICE,
            hostile: false,
            lastInboundAt: { $gte: since },
            customer: { deletedAt: null },
        });
    }

    /**
     * When we last started a message to this customer ourselves: a delivered
     * follow-up or nudge (any of their conversations) or a sent offer.
     *
     * The customer module owns this cross-table read on purpose: the answer
     * is about the customer (what we did to them), and both writers, the
     * platform and marketing modules, already depend on this one.
     *
     * Both status filters are load-bearing. A follow-up that delivered
     * nothing is SKIPPED, not COMPLETED. An offer gets sent_at when it is
     * claimed, before its own skip check runs, so without status = SENT
     * every offer would count itself and skip as CONTACTED_TODAY.
     */
    async lastProactiveContactAt(customerId: string): Promise<Date | null> {
        const [row]: { at: Date | string | null }[] = await this.em
            .getConnection()
            .execute(
                `SELECT GREATEST(
                    (SELECT MAX(f.fired_at) FROM followups f
                        JOIN conversations c ON c.id = f.conversation_id
                        JOIN contact_points cp ON cp.id = c.contact_point_id
                        WHERE cp.customer_id = ? AND f.status = '${ENUM_FOLLOWUP_STATUS.COMPLETED}'
                            AND f.deleted_at IS NULL),
                    (SELECT MAX(m.sent_at) FROM marketing_messages m
                        WHERE m.customer_id = ? AND m.status = '${ENUM_MARKETING_MESSAGE_STATUS.SENT}'
                            AND m.deleted_at IS NULL)
                ) AS at`,
                [customerId, customerId]
            );
        return row?.at ? new Date(row.at) : null;
    }

    /** Counts per tracked link, by each customer's first source. Merged-away
     *  customers count once, under the customer they were merged into. */
    async statsByFirstSource(
        workspaceId: string,
        linkIds: string[]
    ): Promise<(ITrackedLinkStats & { linkId: string })[]> {
        if (!linkIds.length) return [];
        const rows: {
            link_id: string;
            new_customers: string | number;
            potential_customers: string | number;
            orders: string | number;
        }[] = await this.em.getConnection().execute(
            `
            SELECT s.first_tracked_link_id AS link_id,
                COUNT(*) AS new_customers,
                COUNT(*) FILTER (WHERE s.stage IN (?)) AS potential_customers,
                COALESCE(SUM(o.orders), 0) AS orders
            FROM customer_marketing_states s
            JOIN customers c ON c.id = s.customer_id
            LEFT JOIN LATERAL (
                SELECT COUNT(*) AS orders
                FROM orders o
                WHERE o.customer_id = s.customer_id
                    AND o.status = 'CONFIRMED'
                    AND o.deleted_at IS NULL
                    AND o.ordered_at >= s.first_source_at
            ) o ON TRUE
            WHERE s.workspace_id = ?
                AND s.first_tracked_link_id IN (?)
                AND s.deleted_at IS NULL
                AND c.deleted_at IS NULL
                AND c.merged_into_customer_id IS NULL
            GROUP BY s.first_tracked_link_id
            `,
            [POTENTIAL_STAGES, workspaceId, linkIds]
        );
        return rows.map(row => ({
            linkId: row.link_id,
            newCustomers: Number(row.new_customers),
            potentialCustomers: Number(row.potential_customers),
            orders: Number(row.orders),
        }));
    }

    /**
     * A `find` fragment on customers for the list filters. A customer with no
     * row yet counts as Mới biết and Chưa đồng ý, and is never Ngủ đông. The
     * sub-queries are plain values, so one fragment serves both the page and
     * the count query.
     */
    customerListFilter(
        filter: ICustomerMarketingListFilter
    ): Record<string, any> {
        const conditions: Record<string, any>[] = [];
        if (filter.stages?.length) {
            conditions.push(
                this.withMissing(
                    { stage: { $in: filter.stages } },
                    filter.stages.includes(ENUM_CUSTOMER_JOURNEY_STAGE.NEW)
                )
            );
        }
        if (filter.permissions?.length) {
            conditions.push(
                this.withMissing(
                    { permission: { $in: filter.permissions } },
                    filter.permissions.includes(
                        ENUM_CUSTOMER_MARKETING_PERMISSION.PENDING
                    )
                )
            );
        }
        if (filter.dormant !== undefined) {
            // No message and no order since the cutoff, and at least one of them.
            const cutoff = new Date(
                Date.now() - CUSTOMER_MARKETING_DORMANT_DAYS * DAY_MS
            );
            const dormantIds = this.customerIds({
                $and: [
                    {
                        $or: [
                            { lastInboundAt: { $lt: cutoff } },
                            { lastInboundAt: null },
                        ],
                    },
                    {
                        $or: [
                            { lastOrderAt: { $lt: cutoff } },
                            { lastOrderAt: null },
                        ],
                    },
                    {
                        $or: [
                            { lastInboundAt: { $ne: null } },
                            { lastOrderAt: { $ne: null } },
                        ],
                    },
                ],
            });
            conditions.push({
                id: filter.dormant ? { $in: dormantIds } : { $nin: dormantIds },
            });
        }

        if (filter.sourceId) {
            const firstFrom = this.customerIds({
                $or: [
                    { firstTrackedLink: filter.sourceId },
                    { firstTrackedLink: { parent: filter.sourceId } },
                ],
            });

            conditions.push({
                $or: [
                    { id: { $in: firstFrom } },
                    { id: { $in: this.arrivedThrough(filter.sourceId) } },
                ],
            });
        }

        return conditions.length ? { $and: conditions } : {};
    }

    /** Loads Nguồn đầu tiên: the link, its source and its channel. */
    async populateFirstSource(
        states: CustomerMarketingStateEntity[]
    ): Promise<void> {
        const withSource = states.filter(s => s.firstTrackedLink);

        if (withSource.length === 0) return;
        await this.em.populate(withSource, [
            'firstTrackedLink.parent',
            'firstTrackedLink.account',
        ]);
    }

    /** Customers whose row matches, plus those without a row when the default matches. */
    private withMissing(
        where: QBFilterQuery<CustomerMarketingStateEntity>,
        includeMissing: boolean
    ): Record<string, any> {
        const matching = { id: { $in: this.customerIds(where) } };
        return includeMissing
            ? { $or: [matching, { id: { $nin: this.customerIds({}) } }] }
            : matching;
    }

    /**
     * Customers who arrived through a source or one of its codes at any time,
     * from the SOURCE events. A merged-away customer counts as the one it went
     * into. The first source above still matches on its own.
     */
    private arrivedThrough(sourceId: string) {
        const knex = this.em.getKnex();
        const links = knex(TrackedLinkTableName)
            .select('id')
            .where('id', sourceId)
            .orWhere('parent_id', sourceId);
        return knex(`${MarketingEventTableName} as e`)
            .join(`${CustomerTableName} as c`, 'c.id', 'e.customer_id')
            .where('e.kind', ENUM_MARKETING_EVENT_KIND.SOURCE)
            .whereIn('e.tracked_link_id', links)
            .select(knex.raw('COALESCE(c.merged_into_customer_id, c.id)'));
    }

    private customerIds(where: QBFilterQuery<CustomerMarketingStateEntity>) {
        return this.em
            .createQueryBuilder(CustomerMarketingStateEntity, 's')
            .select('s.customer')
            .where(where)
            .getKnexQuery();
    }
}

const POTENTIAL_STAGES = [
    ENUM_CUSTOMER_JOURNEY_STAGE.ASKED_PRICE,
    ENUM_CUSTOMER_JOURNEY_STAGE.BOUGHT_ONCE,
    ENUM_CUSTOMER_JOURNEY_STAGE.BOUGHT_REPEAT,
];
