import {
  useRevokeInvitation,
  useUpdateInvitationRole,
} from "@/hooks/api/invitations";
import { toast } from "@medusajs/ui";
import type { InvitationListResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";

/** What the owner can do with an open invitation, on a row or its sheet. */
export const useInvitationActions = (invitation: InvitationListResponseDto) => {
  const { t } = useTranslation();
  const { mutateAsync: updateRole } = useUpdateInvitationRole();
  const { mutateAsync: revokeInvitation } = useRevokeInvitation();

  return {
    changeRole: (role: string) =>
      toast.promise(updateRole({ id: invitation.id, role }), {
        loading: t("members.invitedMember.updateRole.loading"),
        success: t("members.invitedMember.updateRole.success"),
        error: t("errorBoundary.internalServerErrorMessage"),
      }),
    // The link is for Zalo or a chat when the email does not arrive.
    copyLink: async () => {
      await navigator.clipboard.writeText(invitation.invitationLink);
      toast.success(t("members.pending.linkCopied"));
    },
    revoke: () =>
      toast.promise(revokeInvitation(invitation.id), {
        loading: t("members.invitedMember.revoke.loading"),
        success: t("members.invitedMember.revoke.success"),
        error: t("errorBoundary.internalServerErrorMessage"),
      }),
  };
};
