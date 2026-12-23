import { DatabaseRepository } from '@app/common/database/bases/database.repository';
import {
    IDatabaseFindAllOptions,
    IDatabaseFindOneOptions,
} from '@app/common/database/interfaces/database.interface';
import { ENUM_PAGINATION_ORDER_DIRECTION_TYPE } from '@app/common/pagination/enums/pagination.enum';
import { EntityManager, QueryOrder } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENUM_ACCOUNT_TYPE } from '@app/modules/account/enums/account.enum';
import { ENUM_CONVERSATION_STATUS } from '../../enums/conversation.enum';
import { ENUM_MESSAGE_DIRECTION } from '../../enums/message.enum';
import {
    IConversationCustomerSummary,
    IConversationWaitingCount,
} from '../../interfaces/conversation.interface';
import { IHandoffBrief } from '../../interfaces/handoff-brief.interface';
import { ConversationEntity } from '../entities/conversation.entity';

@Injectable()
export class ConversationRepository extends DatabaseRepository<ConversationEntity> {
    constructor(em: EntityManager) {
        super(em, ConversationEntity);
    }

    /**
     * Saves a handover brief while the handover is open, unless the stored
     * one was written from newer messages: refresh jobs can finish out of
     * order, and an older chat must not hide a question just sent. Returns
     * whether it was saved.
     */
    async saveHandoffBrief(id: string, brief: IHandoffBrief): Promise<boolean> {
        const rows = await this.em.execute(
            `UPDATE "conversations" SET "handoff_brief" = ?::jsonb, "updated_at" = now()
             WHERE "id" = ? AND "handoff_at" IS NOT NULL
               AND ("handoff_brief" IS NULL OR coalesce("handoff_brief"->>'untilAt', '') <= ?)
             RETURNING "id"`,
            [JSON.stringify(brief), id, brief.untilAt]
        );
        return rows.length > 0;
    }

    /**
     * Deletes a channel's conversations and every row that hangs off them,
     * children first (messages and follow-ups keep a non-cascading FK).
     * Orders stay, without their link. Each statement selects by account_id,
     * so it binds one parameter however big the channel is, and also catches
     * a conversation created while the delete runs. Pass the transaction's
     * EntityManager. Returns the deleted conversation ids.
     */
    async deleteByAccount(
        accountId: string,
        tem: EntityManager
    ): Promise<string[]> {
        const ofAccount = `SELECT id FROM "conversations" WHERE "account_id" = ?`;
        await tem.execute(
            `UPDATE "orders" SET "conversation_id" = NULL WHERE "conversation_id" IN (${ofAccount})`,
            [accountId]
        );
        for (const table of [
            'tool_invocations',
            'conversation_activities',
            'followups',
            'conversation_reads',
            'messages',
        ]) {
            await tem.execute(
                `DELETE FROM "${table}" WHERE "conversation_id" IN (${ofAccount})`,
                [accountId]
            );
        }
        const rows: { id: string }[] = await tem.execute(
            `DELETE FROM "conversations" WHERE "account_id" = ? RETURNING "id"`,
            [accountId]
        );
        return rows.map(r => r.id);
    }

    async findByChatbotAccountSender(
        chatbotId: string,
        accountId: string,
        senderId: string
    ): Promise<ConversationEntity | null> {
        return this.findOne({
            chatbot: chatbotId,
            account: accountId,
            senderId,
            deletedAt: null,
        } as any);
    }

    async findOneByIdInWorkspace(
        id: string,
        workspaceId: string,
        options?: IDatabaseFindOneOptions
    ): Promise<ConversationEntity | null> {
        const filter: Record<string, any> = {
            id,
            chatbot: { workspace: workspaceId },
            deletedAt: null,
        };
        return this.findOne(filter as any, options);
    }

    async findByWorkspace(
        workspaceId: string,
        find?: Record<string, any>,
        options?: IDatabaseFindAllOptions
    ): Promise<ConversationEntity[]> {
        const filter: Record<string, any> = {
            chatbot: { workspace: workspaceId },
            deletedAt: null,
            ...find,
        };

        return this.find(filter as any, {
            // The customer names a sender the platform gave no name (#257).
            populate: [
                'chatbot',
                'account',
                'contactPoint',
                'contactPoint.customer',
            ] as any,
            ...withLastMessageOrder(options),
        });
    }

    async countByWorkspace(
        workspaceId: string,
        find?: Record<string, any>
    ): Promise<number> {
        const filter: Record<string, any> = {
            chatbot: { workspace: workspaceId },
            deletedAt: null,
            ...find,
        };

        return this.em.count(ConversationEntity, filter as any, {
            populate: ['chatbot', 'account'] as any,
        });
    }

    /**
     * The marketing backfill (#500): conversations with a Customer and a
     * message since `since`, newest first, after the cursor.
     */
    async findForMarketingBackfill(
        workspaceId: string,
        since: Date,
        cursor: { at: Date; id: string } | null,
        limit: number
    ): Promise<ConversationEntity[]> {
        const after = cursor
            ? {
                  $or: [
                      { lastMessageAt: { $lt: cursor.at } },
                      { lastMessageAt: cursor.at, id: { $lt: cursor.id } },
                  ],
              }
            : {};
        return this.em.find(
            ConversationEntity,
            {
                ...this.marketingBackfillFilter(workspaceId, since),
                ...after,
            },
            {
                orderBy: {
                    lastMessageAt: QueryOrder.DESC,
                    id: QueryOrder.DESC,
                },
                limit,
            }
        );
    }

    countForMarketingBackfill(
        workspaceId: string,
        since: Date
    ): Promise<number> {
        return this.em.count(
            ConversationEntity,
            this.marketingBackfillFilter(workspaceId, since)
        );
    }

    private marketingBackfillFilter(workspaceId: string, since: Date) {
        return {
            chatbot: { workspace: workspaceId },
            contactPoint: { customer: { $ne: null } },
            lastMessageAt: { $gte: since },
            deletedAt: null,
        };
    }

    /** Conversations with a customer who wrote in them since `since`. */
    async findIdsWithCustomerMessageSince(since: Date): Promise<string[]> {
        const rows: { id: string }[] = await this.em.getConnection().execute(
            `
            SELECT conv.id
            FROM conversations conv
            JOIN contact_points cp
                ON cp.id = conv.contact_point_id AND cp.customer_id IS NOT NULL
            WHERE conv.deleted_at IS NULL
                AND conv.last_message_at >= ?
                AND EXISTS (
                    SELECT 1 FROM messages m
                    WHERE m.conversation_id = conv.id
                        AND m.direction = 'INBOUND'
                        AND m.deleted_at IS NULL
                        AND m.date_sent >= ?
                )
            ORDER BY conv.last_message_at
            `,
            [since, since]
        );
        return rows.map(row => row.id);
    }

    /**
     * Chờ bạn (the bot is off, a person answers) per channel and agent pair,
     * counted like the list: live conversations of the workspace's chatbots.
     */
    async countWaitingByChannel(
        workspaceId: string
    ): Promise<IConversationWaitingCount[]> {
        const rows: {
            account_id: string;
            chatbot_id: string;
            count: string;
        }[] = await this.em.getConnection().execute(
            `
            SELECT conv.account_id, conv.chatbot_id, COUNT(*) AS count
            FROM conversations conv
            JOIN chatbots cb ON cb.id = conv.chatbot_id
            WHERE cb.workspace_id = ?::uuid
                AND conv.deleted_at IS NULL
                AND conv.bot_enabled = false
            GROUP BY conv.account_id, conv.chatbot_id
            `,
            [workspaceId]
        );

        return rows.map(row => ({
            accountId: row.account_id,
            chatbotId: row.chatbot_id,
            count: Number(row.count),
        }));
    }

    /**
     * Per customer: how many conversations they have and on which channels.
     * Joined via chatbots so only the given workspace is counted.
     */
    async summarizeByCustomerIds(
        customerIds: string[],
        workspaceId: string
    ): Promise<IConversationCustomerSummary[]> {
        if (customerIds.length === 0) return [];

        const rows: {
            customer_id: string;
            conversation_count: string;
            channels: string[];
            last_message_at: Date | null;
        }[] = await this.em.getConnection().execute(
            `
            SELECT
                cp.customer_id,
                COUNT(*) AS conversation_count,
                ARRAY_AGG(DISTINCT a.type ORDER BY a.type) AS channels,
                MAX(conv.last_message_at) AS last_message_at
            FROM conversations conv
            JOIN contact_points cp ON cp.id = conv.contact_point_id
            JOIN accounts a ON a.id = conv.account_id
            JOIN chatbots cb ON cb.id = conv.chatbot_id
            WHERE cp.customer_id IN (?)
                AND cb.workspace_id = ?::uuid
                AND conv.deleted_at IS NULL
            GROUP BY cp.customer_id
            `,
            [customerIds, workspaceId]
        );

        return rows.map(row => ({
            customerId: row.customer_id,
            conversationCount: Number(row.conversation_count),
            channels: row.channels,
            lastMessageAt: row.last_message_at,
        }));
    }

    /**
     * The customer's last message on each channel type, for the free-message
     * window. Merged-away profiles hand their ContactPoints to the survivor,
     * so this covers every channel of the merged Customer.
     */
    async lastInboundByChannel(
        customerId: string,
        workspaceId: string
    ): Promise<{ channel: ENUM_ACCOUNT_TYPE; lastInboundAt: Date }[]> {
        const rows: { channel: ENUM_ACCOUNT_TYPE; last_inbound_at: Date }[] =
            await this.em.getConnection().execute(
                `
            SELECT a.type AS channel, MAX(m.date_sent) AS last_inbound_at
            FROM messages m
            JOIN conversations conv ON conv.id = m.conversation_id
            JOIN contact_points cp ON cp.id = conv.contact_point_id
            JOIN accounts a ON a.id = conv.account_id
            JOIN chatbots cb ON cb.id = conv.chatbot_id
            WHERE cp.customer_id = ?::uuid
                AND cb.workspace_id = ?::uuid
                AND m.direction = ?
                AND conv.deleted_at IS NULL
            GROUP BY a.type
            `,
                [customerId, workspaceId, ENUM_MESSAGE_DIRECTION.INBOUND]
            );
        return rows.map(row => ({
            channel: row.channel,
            lastInboundAt: new Date(row.last_inbound_at),
        }));
    }

    /**
     * lastInboundByChannel for many customers at once, with the conversation
     * each last wrote in on that channel: where a marketing offer goes.
     * `accountIds` keeps to those pages; leave it out for any page.
     */
    async lastInboundByCustomerChannel(
        customerIds: string[],
        workspaceId: string,
        accountIds?: string[]
    ): Promise<
        {
            customerId: string;
            channel: ENUM_ACCOUNT_TYPE;
            conversationId: string;
            accountId: string;
            lastInboundAt: Date;
        }[]
    > {
        if (!customerIds.length) return [];
        const rows: {
            customer_id: string;
            channel: ENUM_ACCOUNT_TYPE;
            conversation_id: string;
            account_id: string;
            last_inbound_at: Date;
        }[] = await this.em.getConnection().execute(
            `
            SELECT DISTINCT ON (cp.customer_id, a.type)
                cp.customer_id, a.type AS channel, conv.id AS conversation_id,
                conv.account_id, m.date_sent AS last_inbound_at
            FROM messages m
            JOIN conversations conv ON conv.id = m.conversation_id
            JOIN contact_points cp ON cp.id = conv.contact_point_id
            JOIN accounts a ON a.id = conv.account_id
            JOIN chatbots cb ON cb.id = conv.chatbot_id
            WHERE cp.customer_id IN (?)
                AND cb.workspace_id = ?::uuid
                AND m.direction = ?
                AND conv.deleted_at IS NULL
                -- Chats on a page unlinked before 2026-12-04 can still
                -- exist; nothing can be sent through it.
                AND a.deleted_at IS NULL
                ${accountIds ? 'AND conv.account_id IN (?)' : ''}
            ORDER BY cp.customer_id, a.type, m.date_sent DESC
            `,
            [
                customerIds,
                workspaceId,
                ENUM_MESSAGE_DIRECTION.INBOUND,
                ...(accountIds ? [accountIds] : []),
            ]
        );

        return rows.map(row => ({
            customerId: row.customer_id,
            channel: row.channel,
            conversationId: row.conversation_id,
            accountId: row.account_id,
            lastInboundAt: new Date(row.last_inbound_at),
        }));
    }

    /**
     * Moves the customer's delivery (and, for a read, read) watermark forward
     * to the receipt's time, or to the newest of our messages it names. Never
     * backwards, and never past now: a late or skewed receipt changes nothing.
     */
    async advanceCustomerReceipt(
        conversationId: string,
        kind: 'delivery' | 'read',
        at?: Date,
        externalMessageIds?: string[]
    ): Promise<void> {
        const ids = externalMessageIds?.length ? externalMessageIds : null;
        await this.em.getConnection().execute(
            `
            UPDATE conversations c SET
                customer_delivered_at = GREATEST(c.customer_delivered_at, x.at),
                customer_read_at = CASE WHEN ? THEN GREATEST(c.customer_read_at, x.at)
                    ELSE c.customer_read_at END
            FROM (
                -- LEAST skips nulls, so cap at now only once a time is known.
                SELECT LEAST(now(), t.at) AS at FROM (
                    SELECT GREATEST(?::timestamptz, (
                        SELECT max(m.date_sent) FROM messages m
                        WHERE m.conversation_id = ?
                            AND m.direction = ?
                            AND ${ids ? 'm.external_id IN (?)' : 'false'}
                    )) AS at
                ) t
                WHERE t.at IS NOT NULL
            ) x
            WHERE c.id = ?
                -- Skip the write when neither watermark would move.
                AND (
                    c.customer_delivered_at IS DISTINCT FROM GREATEST(c.customer_delivered_at, x.at)
                    OR (? AND c.customer_read_at IS DISTINCT FROM GREATEST(c.customer_read_at, x.at))
                )
            `,
            [
                kind === 'read',
                at ?? null,
                conversationId,
                ENUM_MESSAGE_DIRECTION.OUTBOUND,
                ...(ids ? [ids] : []),
                conversationId,
                kind === 'read',
            ]
        );
    }
}

/**
 * Newest message first, rows without a lastMessageAt (older conversations)
 * last instead of on top as Postgres puts nulls on DESC, then newest created.
 */
function withLastMessageOrder(
    options?: IDatabaseFindAllOptions
): IDatabaseFindAllOptions | undefined {
    const direction = options?.order?.lastMessageAt;
    if (!direction) return options;
    const { order: _order, ...rest } = options;
    const asc = direction === ENUM_PAGINATION_ORDER_DIRECTION_TYPE.ASC;
    return {
        ...rest,
        orderBy: {
            lastMessageAt: asc
                ? QueryOrder.ASC_NULLS_LAST
                : QueryOrder.DESC_NULLS_LAST,
            createdAt: asc ? QueryOrder.ASC : QueryOrder.DESC,
        },
    };
}
