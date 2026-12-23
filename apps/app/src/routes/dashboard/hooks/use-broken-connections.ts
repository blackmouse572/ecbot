import { useAccounts } from "@/hooks/api/accounts";
import { useNavCounts } from "@/hooks/api/nav-counts";
import { useListTools } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAbility } from "@repo/auth";
import {
  BROKEN_CONNECTION_ROWS,
  BROKEN_TOOL_QUERY,
  LINKED_ACCOUNT_QUERY,
} from "../constants";
import type { BrokenConnection, BrokenConnectionsLeft } from "../types";

/**
 * The channels and tools that stopped working, channels first, as many as the
 * "Kết nối bị lỗi" tile lists. Channels come from the list the checklist
 * already loads (a shop has few), filtered like the nav count: blocked, or
 * sends failing. `left` counts, per kind, those the rows leave out (all of
 * them when a list fails to load), so the tile can link to each kind's page.
 */
export const useBrokenConnections = (): {
  rows: BrokenConnection[];
  left: BrokenConnectionsLeft;
  isLoading: boolean;
} => {
  const { workspaceSlug } = useWorkspaceParams();
  const ability = useAbility();
  const counts = useNavCounts();
  const canAccounts = ability.can("read", "ACCOUNT");
  const canTools = ability.can("read", "TOOL");
  const accountsQuery = useAccounts(LINKED_ACCOUNT_QUERY, {
    enabled: canAccounts,
  });
  const toolsQuery = useListTools(workspaceSlug ?? "", BROKEN_TOOL_QUERY, {
    enabled: canTools && !!workspaceSlug,
  });

  const rows: BrokenConnection[] = [
    ...(canAccounts ? (accountsQuery.accounts ?? []) : [])
      .filter((a) => a.status === "BLOCKED" || !!a.sendFailingSince)
      .map((account) => ({ kind: "account" as const, account })),
    ...(canTools ? (toolsQuery.tools ?? []) : []).map((tool) => ({
      kind: "tool" as const,
      tool,
    })),
  ].slice(0, BROKEN_CONNECTION_ROWS);
  const shown = (kind: BrokenConnection["kind"]) =>
    rows.filter((row) => row.kind === kind).length;

  return {
    rows,
    left: {
      accounts: canAccounts
        ? Math.max(0, counts.accountsNeedingAttention - shown("account"))
        : 0,
      tools: canTools
        ? Math.max(0, counts.toolsNeedingAttention - shown("tool"))
        : 0,
    },
    isLoading:
      (canAccounts && accountsQuery.isLoading) ||
      (canTools && toolsQuery.isLoading),
  };
};
