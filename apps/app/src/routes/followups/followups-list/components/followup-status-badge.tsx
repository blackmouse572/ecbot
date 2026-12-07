import { StatusBadge } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

const STATUS_COLORS: Record<
  string,
  "blue" | "green" | "red" | "orange" | "grey"
> = {
  SCHEDULED: "blue",
  COMPLETED: "green",
  FAILED: "red",
  SKIPPED: "orange",
  CANCELLED: "grey",
};

export const FollowupStatusBadge: FC<{ status: string }> = ({ status }) => {
  const { t } = useTranslation();

  return (
    <StatusBadge color={STATUS_COLORS[status] ?? "grey"} className="text-xs">
      {t(`followups.list.status.${status.toLowerCase()}`, status)}
    </StatusBadge>
  );
};
