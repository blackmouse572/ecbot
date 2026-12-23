import { useAccounts } from "@/hooks/api/accounts";
import { useListTools, type ToolListResponseDto } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAbility } from "@repo/auth";
import type { AccountListResponseDto } from "@repo/client";
import {
  BROKEN_CONNECTION_ROWS,
  BROKEN_TOOL_QUERY,
  LINKED_ACCOUNT_QUERY,
} from "../constants";

export type BrokenConnection =
  | { kind: "account"; account: AccountListResponseDto }
  | { kind: "tool"; tool: ToolListResponseDto };

/**
 * The channels and tools that stopped working, channels first, as many as the
 * "Kết nối bị lỗi" tile lists. Channels come from the list the checklist
 * already loads (a shop has few), filtered like the nav count: blocked, or
 * sends failing.
 */
export const useBrokenConnections = (): BrokenConnection[] => {
  const { workspaceSlug } = useWorkspaceParams();
  const ability = useAbility();
  const canAccounts = ability.can("read", "ACCOUNT");
  const canTools = ability.can("read", "TOOL");
  const { accounts } = useAccounts(LINKED_ACCOUNT_QUERY, {
    enabled: canAccounts,
  });
  const { tools } = useListTools(workspaceSlug ?? "", BROKEN_TOOL_QUERY, {
    enabled: canTools && !!workspaceSlug,
  });

  return [
    ...(canAccounts ? (accounts ?? []) : [])
      .filter((a) => a.status === "BLOCKED" || !!a.sendFailingSince)
      .map((account) => ({ kind: "account" as const, account })),
    ...(canTools ? (tools ?? []) : []).map((tool) => ({
      kind: "tool" as const,
      tool,
    })),
  ].slice(0, BROKEN_CONNECTION_ROWS);
};
