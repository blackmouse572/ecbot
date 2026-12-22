import { queryKeysFactory } from "@/libs/query-factory";
import {
  navCountWorkspaceControllerGetV1,
  type NavCountGetResponseDto,
} from "@repo/client";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useWorkspace } from "./workspace";

export const NAV_COUNT_QUERY_KEY = "nav-counts" as const;
export const navCountQueryKeys = queryKeysFactory(NAV_COUNT_QUERY_KEY);

const NAV_COUNT_REFETCH_MS = 30_000;

const EMPTY_COUNTS: NavCountGetResponseDto = {
  pendingSuggestions: 0,
  accountsNeedingAttention: 0,
  toolsNeedingAttention: 0,
  recentPriceAsks: 0,
  knowledgeGaps: 0,
  pendingOrders: 0,
};

/**
 * Workspace "needs attention" counts backing the nav badges and the
 * dashboard's "Cần bạn xử lý". One shared query (30s poll) feeds them all. Ability-awareness is handled by the nav
 * items themselves — each badge lives inside an ability-gated `<Can>` item.
 */
/** The nav-counts query, for a screen that must tell "0" from "not loaded". */
export const navCountsQueryOptions = (slug: string | undefined) =>
  queryOptions({
    queryKey: navCountQueryKeys.detail(slug ?? ""),
    enabled: !!slug,
    // Keep polling through transient errors so the badge self-recovers.
    refetchInterval: NAV_COUNT_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: () =>
      navCountWorkspaceControllerGetV1({
        path: { workspace: slug! },
      }).then((res) => res.data?.data ?? null),
  });

export const useNavCounts = (): NavCountGetResponseDto => {
  const { workspace } = useWorkspace();
  const { data } = useQuery(navCountsQueryOptions(workspace?.slug));

  return data ?? EMPTY_COUNTS;
};
