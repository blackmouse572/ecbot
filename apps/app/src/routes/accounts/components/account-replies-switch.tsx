import { useUpdateRepliesPaused } from "@/hooks/api/accounts";
import { useUISound } from "@/modules/sound";
import { Label, Switch, clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  accountId: string;
  repliesPaused: boolean;
  /** Keeps "Agent trả lời" for screen readers only, e.g. on the Kênh cards. */
  hideLabel?: boolean;
};

/**
 * Turns the agent's replies on this channel on or off, labelled "Agent trả
 * lời". Shared by the channel page header and the Kênh list cards (which
 * show the switch alone and keep the label for screen readers); the change
 * shows at once and rolls back with a toast if it fails.
 */
export const AccountRepliesSwitch: FC<Props> = ({
  accountId,
  repliesPaused,
  hideLabel,
}) => {
  const { t } = useTranslation();
  const setPaused = useUpdateRepliesPaused(accountId);
  const playSound = useUISound();
  const isOn = !repliesPaused;
  const switchId = `account-replies-${accountId}`;

  return (
    <div className="flex items-center gap-x-2">
      <Switch
        id={switchId}
        checked={isOn}
        disabled={setPaused.isPending}
        onCheckedChange={() =>
          setPaused.mutate(isOn, {
            onSuccess: () => !isOn && playSound("toggle-on"),
          })
        }
      />
      <Label
        htmlFor={switchId}
        size="small"
        className={clx("whitespace-nowrap", hideLabel && "sr-only")}
      >
        {t("accounts.details.repliesToggle")}
      </Label>
    </div>
  );
};
