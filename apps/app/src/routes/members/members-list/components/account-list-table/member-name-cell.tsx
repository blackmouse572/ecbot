import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { Avatar, Text } from "@medusajs/ui";
import type { WorkspaceMemberListResponseDto } from "@repo/client";

type MembersNameCellProps = {
  member: Pick<WorkspaceMemberListResponseDto, "user" | "role">;
};

/** Avatar, name and the email under it; the role column says who owns it. */
export const MembersNameCell = ({ member }: MembersNameCellProps) => (
  <div className="flex min-w-0 items-center gap-2">
    <Avatar
      size="small"
      src={member.user.avatar}
      fallback={getAvatarFallback(member.user.name)}
    />
    <div className="flex min-w-0 flex-col">
      <Text size="small" weight="plus" leading="compact" className="truncate">
        {member.user.name}
      </Text>
      <Text
        size="xsmall"
        leading="compact"
        className="text-ui-fg-subtle truncate"
      >
        {member.user.email}
      </Text>
    </div>
  </div>
);
