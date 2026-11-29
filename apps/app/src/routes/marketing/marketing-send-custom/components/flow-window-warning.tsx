import { ExclamationCircle } from "@medusajs/icons";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_FREE_WINDOW_HOURS } from "../../constants";

/**
 * Shown under a Chờ whose next send lands past a channel's free window:
 * customers there cannot get it.
 */
export const FlowWindowWarning: FC<{ hours?: number }> = ({ hours }) => {
  const { t } = useTranslation();

  if (!hours || hours <= MARKETING_FREE_WINDOW_HOURS.META) return null;

  const key =
    hours > MARKETING_FREE_WINDOW_HOURS.ZALO ? "windowAll" : "windowMeta";

  return (
    <div
      role="note"
      className="bg-ui-tag-orange-bg text-ui-tag-orange-text txt-small flex gap-x-2 rounded-md px-3 py-2"
    >
      <ExclamationCircle className="mt-0.5 shrink-0" />
      <span>{t(`marketing.custom.flow.${key}`, { hours })}</span>
    </div>
  );
};
