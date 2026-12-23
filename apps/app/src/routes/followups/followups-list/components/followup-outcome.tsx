import { Text, clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  reason: string;
  /** A send error: the platform's own words, in red. A skip reason is ours
   * and stays quiet. */
  failed?: boolean;
  className?: string;
};

/** Why a reminder did not go out, on one line with the full text on hover. */
export const FollowupOutcome: FC<Props> = ({ reason, failed, className }) => {
  const { t } = useTranslation();
  const text = t(`followups.list.skipReason.${reason}`, reason);

  return (
    <Text
      size="xsmall"
      className={clx(
        "min-w-0 max-w-full truncate",
        failed ? "text-ui-fg-error" : "text-ui-fg-muted",
        className,
      )}
      title={text}
      data-testid="followup-outcome"
    >
      {text}
    </Text>
  );
};
