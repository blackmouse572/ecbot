import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Link as LinkIcon, XMark } from "@medusajs/icons";
import { Text } from "@medusajs/ui";
import { IconMail } from "@tabler/icons-react";
import { ToneIcon } from "@/routes/customers/customer-detail/components/tone-icon";
import type { InvitationListResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { InvitationRoleSelect } from "../../../components/invitation-role-select";
import { useInvitableRoles } from "../../../hooks/use-invitable-roles";
import { useRoleLabel } from "../../../hooks/use-role-label";
import { InvitationSheet } from "./invitation-sheet";
import { PENDING_ROW_CLASS } from "./constants";
import { useInvitationActions } from "./use-invitation-actions";

/**
 * One open invitation: who, when it went out and runs out, its role. On a
 * phone the role turns into words and ⋯ opens a sheet (Doop 10i).
 */
export const PendingInvitationRow: FC<{
  invitation: InvitationListResponseDto;
}> = ({ invitation }) => {
  const { t } = useTranslation();
  const { getDay } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { roles } = useInvitableRoles();
  const roleLabel = useRoleLabel();
  const { changeRole, copyLink, revoke } = useInvitationActions(invitation);

  const role = roles.find((item) => item.id === invitation.role);
  const expires = getDay(invitation.expiresAt);
  const line = isPhone
    ? t("members.pending.invitationShort", {
        role: role
          ? roleLabel(role).label
          : t("members.invitations.defaultRole"),
        expires,
      })
    : t("members.pending.invitation", {
        sent: getDay(invitation.createdAt),
        expires,
      });

  return (
    <div className={PENDING_ROW_CLASS}>
      <div className="flex min-w-0 flex-1 items-center gap-x-3">
        {/* No account yet, so no face: the envelope stands in. */}
        <ToneIcon tone="blue">
          <IconMail />
        </ToneIcon>
        <div className="flex min-w-0 flex-col">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="truncate"
          >
            {invitation.inviteeEmail}
          </Text>
          <Text
            size="xsmall"
            leading="compact"
            className="text-ui-fg-subtle truncate"
          >
            {line}
          </Text>
        </div>
      </div>
      {isPhone ? (
        <InvitationSheet invitation={invitation} />
      ) : (
        <>
          <InvitationRoleSelect
            className="w-[170px]"
            value={invitation.role}
            onValueChange={changeRole}
          />
          <span />
          <ActionMenu
            groups={[
              {
                actions: [
                  {
                    icon: <LinkIcon />,
                    label: t("members.pending.copyLink"),
                    onClick: () => void copyLink(),
                  },
                ],
              },
              {
                actions: [
                  {
                    icon: <XMark />,
                    label: t("members.pending.revoke"),
                    onClick: () => void revoke(),
                  },
                ],
              },
            ]}
          />
        </>
      )}
    </div>
  );
};
