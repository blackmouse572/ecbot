import { useUpdateRepliesPaused } from "@/hooks/api/accounts";
import { useUISound } from "@/modules/sound";
import { Label, Switch } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  accountId: string;
  repliesPaused: boolean;
};

/**
 * Turns the agent's replies on this channel on or off, labelled "Agent trả
 * lời" (DESIGN.md: a toggle that can be changed has a label). Shared by the
 * channel page header and the Kênh list cards; the change shows at once and
 * rolls back with a toast if it fails.
 */
export const AccountRepliesSwitch: FC<Props> = ({
  accountId,
  repliesPaused,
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
      <Label htmlFor={switchId} size="small" className="whitespace-nowrap">
        {t("accounts.details.repliesToggle")}
      </Label>
    </div>
  );
};
