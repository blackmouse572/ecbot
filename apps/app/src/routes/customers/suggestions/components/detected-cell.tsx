import { formatRelativeTime } from "@/utils/formatters";
import { Text, Tooltip } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** "5 phút trước", with the exact time (no seconds) on hover. */
export const DetectedCell: FC<{ date: string }> = ({ date }) => {
  const { i18n } = useTranslation();

  return (
    <Tooltip
      content={new Date(date).toLocaleString(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short",
      })}
    >
      <Text size="small" className="truncate">
        {formatRelativeTime(date, i18n.language)}
      </Text>
    </Tooltip>
  );
};
