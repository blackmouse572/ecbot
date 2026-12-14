import { Text } from "@medusajs/ui";
import { IconClock } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useDate } from "@/hooks/use-date";

interface Props {
  /** Customer messages since our last reply. */
  count: number;
  /** When the oldest of them arrived. */
  since: string;
}

/** Under the newest customer message while a handed-over chat waits for
 *  staff, so nobody misses the questions that came in after the handover. */
export const UnansweredMarker: FC<Props> = ({ count, since }) => {
  const { t } = useTranslation();
  const { getRelativeDate } = useDate();

  return (
    <div className="text-ui-tag-orange-text flex items-center gap-x-1.5 pt-1">
      <IconClock size={12} stroke={1.75} className="shrink-0" />
      <Text size="xsmall" leading="compact">
        {t("conversations.handoffBrief.waiting", {
          count,
          duration: getRelativeDate(new Date(since)),
        })}
      </Text>
    </div>
  );
};
