import { useDeleteWorkspaceMember, useMe } from "@/hooks/api";
import { useIsWorkspaceOwner } from "@/hooks/use-is-workspace-owner";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { toast, usePrompt } from "@medusajs/ui";
import type { WorkspaceMemberListResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

type ManagedMember = Pick<WorkspaceMemberListResponseDto, "id" | "user"> & {
  role: Pick<WorkspaceMemberListResponseDto["role"], "type">;
};

/**
 * Change-role and remove for one member. The API lets only the workspace
 * owner do either, and the owner's own membership is never changed here,
 * so `canManage` is false for everyone else and on the owner's row.
 */
export const useMemberActions = (
  member: ManagedMember,
  options?: { onRemoved?: () => void },
) => {
  const { t } = useTranslation();
  const { user: currentUser } = useMe();
  const { isOwner } = useIsWorkspaceOwner();
  const { workspaceSlug } = useWorkspaceParams();
  const location = useLocation();
  const navigate = useNavigate();
  const prompt = usePrompt();
  const removeMember = useDeleteWorkspaceMember();

  const canManage =
    isOwner &&
    member.role.type !== "WORKSPACE_OWNER" &&
    currentUser?.id !== member.user.id;

  const openRoleAssignment = () => {
    const base = `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceMember}`;
    navigate(`${base}/${member.id}/assign`, {
      state: { prev: location.pathname },
    });
  };

  const removeFromWorkspace = async () => {
    const confirmed = await prompt({
      title: t("members.removeMember.title"),
      description: t("members.removeMember.description"),
      variant: "danger",
      confirmText: t("members.removeMember.confirmButton"),
      cancelText: t("actions.cancel"),
    });
    if (!confirmed) {
      return;
    }

    toast.promise(
      removeMember.mutateAsync(member.id).then(() => options?.onRemoved?.()),
      {
        loading: t("members.removeMember.loading"),
        success: t("members.removeMember.success"),
        error: t("errorBoundary.internalServerErrorTitle"),
      },
    );
  };

  return { canManage, openRoleAssignment, removeFromWorkspace };
};
