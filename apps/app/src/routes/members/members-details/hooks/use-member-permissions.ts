import { useMe } from "@/hooks/api";
import { useWorkspaceRole } from "@/hooks/api/workspace-roles";
import { useIsWorkspaceOwner } from "@/hooks/use-is-workspace-owner";
import type {
  RoleGetResponseDto,
  WorkspaceMemberGetResponseDto,
} from "@repo/client";

/**
 * The permissions of a member's role, when the viewer may read them. Role
 * details are owner-only on the API, so the owner reads the role; a member
 * reads their own from their workspace profile; anyone else gets undefined.
 * The owner role has no breakdown: it can do everything.
 */
export const useMemberPermissions = (
  member: WorkspaceMemberGetResponseDto,
): RoleGetResponseDto["permissions"] | undefined => {
  const { isOwner } = useIsWorkspaceOwner();
  const { user: me } = useMe();
  const isOwnerRole = member.role.type === "WORKSPACE_OWNER";
  const { role } = useWorkspaceRole(member.role.id, {
    enabled: isOwner && !isOwnerRole,
  });

  if (isOwnerRole) return undefined;
  if (isOwner) return role?.permissions;
  if (me?.id === member.user.id && me && "workspaceMember" in me) {
    return me.workspaceMember?.role.permissions;
  }
  return undefined;
};
