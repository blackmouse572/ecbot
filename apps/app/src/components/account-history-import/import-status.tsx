import type { AccountHistoryImportResponseDto } from "@repo/client";
import { clx, Text } from "@medusajs/ui";
import {
  IconAlertCircleFilled,
  IconCircleCheckFilled,
  IconCircleDashed,
  IconClock,
  IconClockPause,
  IconPercentage25,
  type Icon,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Status = AccountHistoryImportResponseDto["status"];

const STATUS_ICON: Record<Status, { icon: Icon; className: string }> = {
  RUNNING: { icon: IconPercentage25, className: "text-ui-tag-blue-icon" },
  DONE: { icon: IconCircleCheckFilled, className: "text-ui-tag-green-icon" },
  FULL: { icon: IconAlertCircleFilled, className: "text-ui-tag-orange-icon" },
  FAILED: { icon: IconAlertCircleFilled, className: "text-ui-tag-red-icon" },
  PAUSED: { icon: IconClockPause, className: "text-ui-fg-muted" },
  WAITING_AGENT: { icon: IconCircleDashed, className: "text-ui-fg-muted" },
  QUEUED: { icon: IconClock, className: "text-ui-fg-muted" },
};

type Props = {
  status: Status;
  /** Replaces the plain status name, e.g. with how far the import got. */
  label?: string;
};

/** Coloured icon plus label for where a channel's old-message import is. */
export const ImportStatus: FC<Props> = ({ status, label }) => {
  const { t } = useTranslation();
  const { icon: StatusIcon, className } = STATUS_ICON[status];
  return (
    <span className="inline-flex items-center gap-x-1.5">
      <StatusIcon size={16} className={clx("shrink-0", className)} />
      <Text size="small" leading="compact" className="text-ui-fg-subtle">
        {label ?? t(`accounts.historyImport.statuses.${status}`)}
      </Text>
    </span>
  );
};
