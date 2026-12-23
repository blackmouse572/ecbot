import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { ENUM_ACCOUNT_STATUS } from '@app/modules/account/enums/account.enum';
import { CustomerMergeSuggestionRepository } from '@app/modules/customer/repository/repositories/customer-merge-suggestion.repository';
import { ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS } from '@app/modules/customer/enums/customer.enum';
import { CustomerMarketingStateRepository } from '@app/modules/customer/repository/repositories/customer-marketing-state.repository';
import { ENUM_CUSTOMER_JOURNEY_STAGE } from '@app/modules/customer/enums/customer-marketing.enum';
import { KnowledgeGapRepository } from '@app/modules/knowledge-base/repository/repositories/knowledge-gap.repository';
import { ENUM_KNOWLEDGE_GAP_STATUS } from '@app/modules/knowledge-base/enums/knowledge-gap-status.enum';
import { OrderRepository } from '@app/modules/order/repository/repositories/order.repository';
import { ENUM_ORDER_STATUS } from '@app/modules/order/enums/order.enum';
import { ToolRepository } from '@app/modules/tool/repository/repositories/tool.repository';
import { ENUM_TOOL_STATUS } from '@app/modules/tool/enums/tool-status.enum';

describe('nav-count repository counters', () => {
    it('counts only PENDING merge suggestions for the workspace', async () => {
        const getTotal = jest.fn().mockResolvedValue(4);
        const repo = Object.create(
            CustomerMergeSuggestionRepository.prototype
        ) as any;
        repo.getTotal = getTotal;

        await expect(repo.countPendingByWorkspace('ws-1')).resolves.toBe(4);
        expect(getTotal).toHaveBeenCalledWith({
            workspace: 'ws-1',
            status: ENUM_CUSTOMER_MERGE_SUGGESTION_STATUS.PENDING,
            deletedAt: null,
        });
    });

    it('counts BLOCKED or send-failing accounts for the workspace', async () => {
        const getTotal = jest.fn().mockResolvedValue(2);
        const repo = Object.create(AccountRepository.prototype) as any;
        repo.getTotal = getTotal;

        await expect(
            repo.countNeedingAttentionByWorkspace('ws-1')
        ).resolves.toBe(2);
        expect(getTotal).toHaveBeenCalledWith({
            workspace: 'ws-1',
            $or: [
                { status: ENUM_ACCOUNT_STATUS.BLOCKED },
                { sendFailingSince: { $ne: null } },
            ],
            deletedAt: null,
        });
    });

    it('counts tools in a broken-connection status for the workspace', async () => {
        const countAll = jest.fn().mockResolvedValue(1);
        const repo = Object.create(ToolRepository.prototype) as any;
        repo.countAll = countAll;

        await expect(
            repo.countNeedingAttentionByWorkspace('ws-1')
        ).resolves.toBe(1);
        expect(countAll).toHaveBeenCalledWith({
            workspace: { id: 'ws-1' },
            status: {
                $in: [
                    ENUM_TOOL_STATUS.NEEDS_REAUTH,
                    ENUM_TOOL_STATUS.EXPIRED,
                    ENUM_TOOL_STATUS.REVOKED,
                ],
            },
        });
    });

    it('counts Hỏi giá customers who wrote since the cutoff, never hostile ones', async () => {
        const getTotal = jest.fn().mockResolvedValue(4);
        const repo = Object.create(
            CustomerMarketingStateRepository.prototype
        ) as any;
        repo.getTotal = getTotal;
        const since = new Date('2026-12-12T09:00:00Z');

        await expect(repo.countRecentPriceAsks('ws-1', since)).resolves.toBe(4);
        expect(getTotal).toHaveBeenCalledWith({
            workspace: 'ws-1',
            stage: ENUM_CUSTOMER_JOURNEY_STAGE.ASKED_PRICE,
            hostile: false,
            lastInboundAt: { $gte: since },
            customer: { deletedAt: null },
        });
    });

    it("counts open questions of the workspace's live agents", async () => {
        const getTotal = jest.fn().mockResolvedValue(5);
        const repo = Object.create(KnowledgeGapRepository.prototype) as any;
        repo.getTotal = getTotal;

        await expect(repo.countOpenByWorkspace('ws-1')).resolves.toBe(5);
        expect(getTotal).toHaveBeenCalledWith({
            workspace: 'ws-1',
            status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
            deletedAt: null,
            chatbot: { deletedAt: null },
        });
    });

    it("pages a workspace's open questions with the list's filters, such as one conversation's", async () => {
        const find = jest.fn().mockResolvedValue([]);
        const repo = Object.create(KnowledgeGapRepository.prototype) as any;
        repo.find = find;
        const conversation = {
            askedConversationIds: { $contains: ['conv-1'] },
        };
        const options = { paging: { limit: 5, offset: 0 } };

        await repo.findOpenByWorkspace('ws-1', conversation, options);

        expect(find).toHaveBeenCalledWith(
            {
                askedConversationIds: { $contains: ['conv-1'] },
                workspace: 'ws-1',
                status: ENUM_KNOWLEDGE_GAP_STATUS.OPEN,
                deletedAt: null,
                chatbot: { deletedAt: null },
            },
            options
        );
    });

    it('counts the orders waiting in Chờ chốt for the workspace', async () => {
        const getTotal = jest.fn().mockResolvedValue(3);
        const repo = Object.create(OrderRepository.prototype) as any;
        repo.getTotal = getTotal;

        await expect(repo.countPendingByWorkspace('ws-1')).resolves.toBe(3);
        expect(getTotal).toHaveBeenCalledWith({
            workspace: 'ws-1',
            status: ENUM_ORDER_STATUS.PENDING,
            deletedAt: null,
        });
    });
});
