import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { Avatar, Text } from "@medusajs/ui";
import type { WorkspaceMemberListResponseDto } from "@repo/client";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

type MembersNameCellProps = {
  member: Pick<WorkspaceMemberListResponseDto, "user" | "role">;
  /** The signed-in user's own row gets a "Bạn" tag. */
  isSelf?: boolean;
  /** What goes under the name; the email by default. */
  detail?: ReactNode;
};

/** Avatar, name and the email under it; the role column says who owns it. */
export const MembersNameCell = ({
  member,
  isSelf,
  detail,
}: MembersNameCellProps) => {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar
        size="small"
        src={member.user.avatar}
        fallback={getAvatarFallback(member.user.name)}
      />
      <div className="flex min-w-0 flex-col">
        <div className="flex min-w-0 items-center gap-x-1.5">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="truncate"
          >
            {member.user.name}
          </Text>
          {isSelf && (
            <Text
              size="xsmall"
              leading="compact"
              className="text-ui-fg-muted shrink-0"
            >
              {t("members.list.you")}
            </Text>
          )}
        </div>
        <Text
          size="xsmall"
          leading="compact"
          className="text-ui-fg-subtle truncate"
        >
          {detail ?? member.user.email}
        </Text>
      </div>
    </div>
  );
};
