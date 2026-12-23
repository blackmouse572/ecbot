import { EntityManager, knex } from '@mikro-orm/postgresql';
import { ConversationRepository } from '../../../../src/modules/conversation/repository/repositories/conversation.repository';
import { KnowledgeGapRepository } from '../../../../src/modules/knowledge-base/repository/repositories/knowledge-gap.repository';
import { OrderRepository } from '../../../../src/modules/order/repository/repositories/order.repository';

// Hội thoại's Lọc nhanh: Đơn chờ chốt and Thiếu kiến thức narrow the inbox
// through sub-queries, and Chờ bạn is counted per channel and agent.
describe('Hội thoại quick filters', () => {
    const em = {
        getKnex: () => knex({ client: 'pg' }),
    } as unknown as EntityManager;

    const sql = (fragment: Record<string, any>): string =>
        fragment.id.$in.toQuery();

    it('Đơn chờ chốt: customers with a live order waiting to be confirmed', () => {
        const filter = new OrderRepository(em).pendingCustomerFilter('ws-1');

        expect(sql(filter)).toBe(
            `select "customer_id" from "orders" where "workspace_id" = 'ws-1' and "status" = 'PENDING' and "deleted_at" is null`
        );
    });

    it("Thiếu kiến thức: conversations that asked a question a live agent couldn't answer", () => {
        const filter = new KnowledgeGapRepository(em).openConversationFilter(
            'ws-1'
        );

        expect(sql(filter)).toBe(
            `select unnest("g"."asked_conversation_ids")::uuid from "knowledge_gaps" as "g" inner join "chatbots" as "c" on "c"."id" = "g"."chatbot_id" where "g"."workspace_id" = 'ws-1' and "g"."status" = 'OPEN' and "g"."deleted_at" is null and "c"."deleted_at" is null`
        );
    });

    it('counts Chờ bạn per channel and agent, scoped to the workspace', async () => {
        const execute = jest
            .fn()
            .mockResolvedValue([
                { account_id: 'acc-1', chatbot_id: 'bot-1', count: '3' },
            ]);
        const repo = new ConversationRepository({
            getConnection: () => ({ execute }),
        } as unknown as EntityManager);

        const rows = await repo.countWaitingByChannel('ws-1');

        expect(rows).toEqual([
            { accountId: 'acc-1', chatbotId: 'bot-1', count: 3 },
        ]);
        const [query, params] = execute.mock.calls[0];
        expect(query).toMatch(/bot_enabled\s*=\s*false/i);
        expect(query).toMatch(/deleted_at is null/i);
        expect(params).toEqual(['ws-1']);
    });
});
