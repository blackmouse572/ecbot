import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Trash } from "@medusajs/icons";
import { Avatar, Button, Container, Heading, Text } from "@medusajs/ui";
import type { WorkspaceMemberGetResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useMemberActions } from "../../../hooks/use-member-actions";

type MemberHeaderSectionProps = { member: WorkspaceMemberGetResponseDto };

/** Page head: who the member is, plus the owner's change-role and remove. */
export const MemberHeaderSection: FC<MemberHeaderSectionProps> = ({
  member,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const navigate = useNavigate();
  const { canManage, openRoleAssignment, removeFromWorkspace } =
    useMemberActions(member, {
      onRemoved: () =>
        navigate(
          `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceMember}`,
          { replace: true },
        ),
    });

  return (
    <Container className="flex items-center justify-between gap-x-4 px-6 py-4">
      <div className="flex min-w-0 items-center gap-x-3">
        <Avatar
          size="large"
          src={member.user.avatar}
          fallback={getAvatarFallback(member.user.name)}
        />
        <div className="flex min-w-0 flex-col">
          <Heading level="h1" className="truncate">
            {member.user.name}
          </Heading>
          <Text size="small" className="text-ui-fg-subtle truncate">
            {member.user.email}
          </Text>
        </div>
      </div>
      {canManage && (
        <div className="flex shrink-0 items-center gap-x-2">
          <Button variant="secondary" size="small" onClick={openRoleAssignment}>
            {t("members.detail.changeRole")}
          </Button>
          <ActionMenu
            groups={[
              {
                actions: [
                  {
                    icon: <Trash />,
                    label: t("members.removeMember.confirmButton"),
                    onClick: removeFromWorkspace,
                  },
                ],
              },
            ]}
          />
        </div>
      )}
    </Container>
  );
};
