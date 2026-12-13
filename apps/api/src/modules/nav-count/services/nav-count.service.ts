import { AccountRepository } from '@app/modules/account/repository/repositories/account.repository';
import { CustomerMarketingStateRepository } from '@app/modules/customer/repository/repositories/customer-marketing-state.repository';
import { CustomerMergeSuggestionRepository } from '@app/modules/customer/repository/repositories/customer-merge-suggestion.repository';
import { KnowledgeGapRepository } from '@app/modules/knowledge-base/repository/repositories/knowledge-gap.repository';
import { ToolRepository } from '@app/modules/tool/repository/repositories/tool.repository';
import { Injectable } from '@nestjs/common';
import { NAV_COUNT_PRICE_ASK_WINDOW_MS } from '../constants/nav-count.constant';
import { INavCounts } from '../interfaces/nav-count.interface';

/**
 * Aggregates the "needs attention" counts of a workspace: nav badges
 * (pending customer-merge suggestions, blocked accounts, broken tools) and
 * the dashboard's "Cần bạn xử lý" tasks (recent price asks, questions the
 * bot could not answer).
 */
@Injectable()
export class NavCountService {
    constructor(
        private readonly suggestionRepository: CustomerMergeSuggestionRepository,
        private readonly accountRepository: AccountRepository,
        private readonly toolRepository: ToolRepository,
        private readonly marketingStateRepository: CustomerMarketingStateRepository,
        private readonly knowledgeGapRepository: KnowledgeGapRepository
    ) {}

    async getWorkspaceCounts(workspaceId: string): Promise<INavCounts> {
        const since = new Date(Date.now() - NAV_COUNT_PRICE_ASK_WINDOW_MS);
        // Display-only counts: a single failing count must not 500 the whole
        // response, so settle independently and fall back to 0 per section.
        const [pending, accounts, tools, priceAsks, gaps] =
            await Promise.allSettled([
                this.suggestionRepository.countPendingByWorkspace(workspaceId),
                this.accountRepository.countNeedingAttentionByWorkspace(
                    workspaceId
                ),
                this.toolRepository.countNeedingAttentionByWorkspace(
                    workspaceId
                ),
                this.marketingStateRepository.countRecentPriceAsks(
                    workspaceId,
                    since
                ),
                this.knowledgeGapRepository.countOpenByWorkspace(workspaceId),
            ]);

        const valueOf = (result: PromiseSettledResult<number>): number =>
            result.status === 'fulfilled' ? result.value : 0;

        return {
            pendingSuggestions: valueOf(pending),
            accountsNeedingAttention: valueOf(accounts),
            toolsNeedingAttention: valueOf(tools),
            recentPriceAsks: valueOf(priceAsks),
            knowledgeGaps: valueOf(gaps),
        };
    }
}
