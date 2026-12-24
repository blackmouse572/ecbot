import { useTrackOnce } from "@/analytics/use-track-once";
import { KB_STATUS_CONFIG } from "@/routes/knowledge-base/constants";
import { StatusBadge, Tooltip } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { useDate } from "../../../../../hooks/use-date";
import { localizeIngestError } from "../../../utils/localize-ingest-error";

export function KnowledgeItemStatusCell({
  status,
  errorMessage,
  processedAt,
}: {
  status: KnowledgeItemResponseDto["status"];
  errorMessage?: KnowledgeItemResponseDto["errorMessage"];
  processedAt?: KnowledgeItemResponseDto["processedAt"];
}) {
  const { getFullDate } = useDate();
  const { t } = useTranslation();
  // Once per page load however many failed rows show.
  useTrackOnce(
    status === "FAILED" ? "knowledge_failed_seen" : null,
    {},
    "list",
  );
  const statusConfig =
    KB_STATUS_CONFIG[status as keyof typeof KB_STATUS_CONFIG] ||
    KB_STATUS_CONFIG.DRAFT;

  const badge = (
    <StatusBadge color={statusConfig.color} className="whitespace-nowrap">
      {statusConfig.label}
    </StatusBadge>
  );

  // A failed item says why on hover; a ready one says when it was read.
  const tooltip =
    status === "FAILED" && errorMessage
      ? localizeIngestError(errorMessage, t)
      : status === "COMPLETED" && processedAt
        ? getFullDate({ date: new Date(processedAt), includeTime: true })
        : null;

  if (!tooltip) {
    return <div className="flex items-center gap-1">{badge}</div>;
  }
  return (
    <Tooltip content={tooltip}>
      <div className="flex w-fit cursor-default items-center gap-1">
        {badge}
      </div>
    </Tooltip>
  );
}
