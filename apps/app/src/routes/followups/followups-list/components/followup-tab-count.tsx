import { useFollowups } from "@/hooks/api/followups";
import type { FC } from "react";

/** How many reminders a tab holds; nothing until it is known. */
export const FollowupTabCount: FC<{ status: string }> = ({ status }) => {
  const { count, isLoading } = useFollowups({ status, perPage: 1 });
  if (isLoading) return null;

  return <span className="text-ui-fg-muted ml-1.5 tabular-nums">{count}</span>;
};
