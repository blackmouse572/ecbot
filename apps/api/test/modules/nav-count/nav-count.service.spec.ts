import { NavCountService } from '@app/modules/nav-count/services/nav-count.service';

describe('NavCountService', () => {
    const repos = (overrides: Record<string, jest.Mock> = {}) => ({
        suggestion: {
            countPendingByWorkspace:
                overrides.suggestions ?? jest.fn().mockResolvedValue(3),
        },
        account: {
            countNeedingAttentionByWorkspace:
                overrides.accounts ?? jest.fn().mockResolvedValue(2),
        },
        tool: {
            countNeedingAttentionByWorkspace:
                overrides.tools ?? jest.fn().mockResolvedValue(1),
        },
        state: {
            countRecentPriceAsks:
                overrides.priceAsks ?? jest.fn().mockResolvedValue(4),
        },
        gap: {
            countOpenByWorkspace:
                overrides.gaps ?? jest.fn().mockResolvedValue(5),
        },
        order: {
            countPendingByWorkspace:
                overrides.orders ?? jest.fn().mockResolvedValue(6),
        },
    });

    const build = (r: ReturnType<typeof repos>) =>
        new NavCountService(
            r.suggestion as any,
            r.account as any,
            r.tool as any,
            r.state as any,
            r.gap as any,
            r.order as any
        );

    it('aggregates the workspace counts in one shape', async () => {
        const r = repos();
        jest.useFakeTimers().setSystemTime(new Date('2026-12-13T09:00:00Z'));

        const result = await build(r).getWorkspaceCounts('ws-1');

        expect(result).toEqual({
            pendingSuggestions: 3,
            accountsNeedingAttention: 2,
            toolsNeedingAttention: 1,
            recentPriceAsks: 4,
            knowledgeGaps: 5,
            pendingOrders: 6,
        });
        expect(r.order.countPendingByWorkspace).toHaveBeenCalledWith('ws-1');
        expect(r.suggestion.countPendingByWorkspace).toHaveBeenCalledWith(
            'ws-1'
        );
        // "Trong 24h qua": customers at Hỏi giá who wrote since yesterday.
        expect(r.state.countRecentPriceAsks).toHaveBeenCalledWith(
            'ws-1',
            new Date('2026-12-12T09:00:00Z')
        );
        expect(r.gap.countOpenByWorkspace).toHaveBeenCalledWith('ws-1');
        jest.useRealTimers();
    });

    it('falls back to 0 for a section whose count query fails', async () => {
        const r = repos({
            accounts: jest.fn().mockRejectedValue(new Error('db down')),
            gaps: jest.fn().mockRejectedValue(new Error('db down')),
        });

        const result = await build(r).getWorkspaceCounts('ws-1');

        expect(result).toEqual({
            pendingSuggestions: 3,
            accountsNeedingAttention: 0,
            toolsNeedingAttention: 1,
            recentPriceAsks: 4,
            knowledgeGaps: 0,
            pendingOrders: 6,
        });
    });
});
