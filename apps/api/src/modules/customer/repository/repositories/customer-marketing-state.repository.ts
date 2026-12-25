import { ENUM_MARKETING_MESSAGE_STATUS } from '@app/modules/marketing/enums/marketing-send.enum';
import { ENUM_FOLLOWUP_STATUS } from '@app/modules/platform/constants/followup.constant';
import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import { EntityManager, QBFilterQuery } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { CUSTOMER_MARKETING_DORMANT_DAYS } from '../../constants/customer-marketing.constant';
import {
    ENUM_CUSTOMER_JOURNEY_STAGE,
    ENUM_CUSTOMER_MARKETING_PERMISSION,
} from '../../enums/customer-marketing.enum';
import { ICustomerMarketingListFilter } from '../../interfaces/customer-marketing.interface';
import { CustomerMarketingStateEntity } from '../entities/customer-marketing-state.entity';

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

    private customerIds(where: QBFilterQuery<CustomerMarketingStateEntity>) {
        return this.em
            .createQueryBuilder(CustomerMarketingStateEntity, 's')
            .select('s.customer')
            .where(where)
            .getKnexQuery();
    }
}
