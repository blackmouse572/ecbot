import {
  pausedCountQueryOptions,
  usePausedConversationsCount,
} from "@/hooks/api/conversations";
import { navCountsQueryOptions, useNavCounts } from "@/hooks/api/nav-counts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAbility } from "@repo/auth";
import { useQuery } from "@tanstack/react-query";
import { ATTENTION_MAX_TILES } from "../constants";
import type { AttentionTile } from "../types";

/**
 * The kinds of work waiting for this member on Hôm nay, most urgent first:
 * broken connections stop the bot, then customers waiting, orders to confirm,
 * questions to teach, price asks. Each counts only what the member may act
 * on, and a kind with nothing to do is left out. `isLoading` tells a count
 * still on its way from a zero.
 */
export const useAttentionTiles = (): {
  tiles: AttentionTile[];
  isLoading: boolean;
} => {
  const ability = useAbility();
  const { workspaceSlug } = useWorkspaceParams();
  const waiting = usePausedConversationsCount();
  const counts = useNavCounts();
  const countsQuery = useQuery(navCountsQueryOptions(workspaceSlug));
  const waitingQuery = useQuery(pausedCountQueryOptions(workspaceSlug));

  const tiles: AttentionTile[] = [
    {
      key: "connections",
      count:
        (ability.can("read", "ACCOUNT") ? counts.accountsNeedingAttention : 0) +
        (ability.can("read", "TOOL") ? counts.toolsNeedingAttention : 0),
    },
    {
      key: "waiting",
      count: ability.can("read", "CONVERSATION") ? waiting : 0,
    },
    {
      key: "orders",
      count: ability.can("read", "ORDER") ? counts.pendingOrders : 0,
    },
    {
      // Same gate as the Kiến thức sidebar entry: answering creates or edits
      // the agent's FAQ item, which needs the full knowledge permission set.
      key: "knowledgeGaps",
      count: ability.can("manage", "KNOWLEDGE_BASE") ? counts.knowledgeGaps : 0,
    },
    {
      key: "priceAsks",
      count: ability.can("read", "CUSTOMER") ? counts.recentPriceAsks : 0,
    },
  ];

  return {
    tiles: tiles.filter((tile) => tile.count > 0).slice(0, ATTENTION_MAX_TILES),
    isLoading: countsQuery.isLoading || waitingQuery.isLoading,
  };
};
