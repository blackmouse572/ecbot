import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import { Avatar, Text } from "@medusajs/ui";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@repo/ui/components";
import type { FC, ReactNode } from "react";

type UserHoverCardProps = {
  user: { name?: string | null; email: string; avatar?: string | null };
  /** What opens the card on hover: the avatar, the name, or both. */
  children: ReactNode;
};

/** A member's picture, name and email, shown while their avatar or name is hovered. */
export const UserHoverCard: FC<UserHoverCardProps> = ({ user, children }) => {
  const name = user.name || user.email;

  return (
    <HoverCard openDelay={300} closeDelay={100}>
      <HoverCardTrigger asChild>{children}</HoverCardTrigger>
      <HoverCardContent align="start" className="w-64 p-3">
        <div className="flex items-center gap-3">
          <Avatar
            size="large"
            src={user.avatar ?? undefined}
            fallback={getAvatarFallback(name, { upperCase: true })}
          />
          <div className="flex min-w-0 flex-col">
            <Text
              size="small"
              weight="plus"
              className="text-ui-fg-base truncate"
            >
              {name}
            </Text>
            <Text size="small" className="text-ui-fg-subtle truncate">
              {user.email}
            </Text>
          </div>
        </div>
      </HoverCardContent>
    </HoverCard>
  );
};
