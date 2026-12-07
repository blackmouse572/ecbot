import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** Why a reminder did not go out, cut to the column with the full text on
 * hover. */
export const FollowupOutcome: FC<{ reason: string }> = ({ reason }) => {
  const { t } = useTranslation();
  const text = t(`followups.list.skipReason.${reason}`, reason);

  return (
    <Text
      size="xsmall"
      className="text-ui-fg-muted min-w-0 truncate"
      title={text}
      data-testid="followup-outcome"
    >
      {text}
    </Text>
  );
};
