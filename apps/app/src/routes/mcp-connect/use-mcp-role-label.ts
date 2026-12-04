import { useRoleLabel } from "@/routes/members/hooks/use-role-label";
import type { ClientCredentialMcpWorkspaceResponseDto } from "@/hooks/api/mcp-connect";
import { useCallback } from "react";

/** The user's role in a workspace, named as the role list names it. */
export function useMcpRoleLabel() {
  const roleLabel = useRoleLabel();
  return useCallback(
    ({ isOwner, role }: ClientCredentialMcpWorkspaceResponseDto) =>
      roleLabel({
        name: role ?? "",
        type: isOwner ? "WORKSPACE_OWNER" : "WORKSPACE_MEMBER",
      }).label,
    [roleLabel],
  );
}
