import { Pencil, Trash } from "@medusajs/icons";
import type { WorkspaceMemberListResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { useMemberActions } from "../../../hooks/use-member-actions";

type MemberRowActionsProps = { member: WorkspaceMemberListResponseDto };

/** Row menu of the members table: assign a role, or remove the member. */
export const MemberRowActions = ({ member }: MemberRowActionsProps) => {
  const { t } = useTranslation();
  const { canManage, openRoleAssignment, removeFromWorkspace } =
    useMemberActions(member);

  if (!canManage) {
    return null;
  }

  const groups = [
    {
      actions: [
        {
          icon: <Pencil />,
          label: t("members.assignRole.title"),
          onClick: openRoleAssignment,
        },
      ],
    },
    {
      actions: [
        {
          icon: <Trash />,
          label: t("members.removeMember.confirmButton"),
          onClick: removeFromWorkspace,
        },
      ],
    },
  ];

  return <ActionMenu groups={groups} />;
};
