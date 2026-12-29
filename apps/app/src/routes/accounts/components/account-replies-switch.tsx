import { useUpdateRepliesPaused } from "@/hooks/api/accounts";
import { useUISound } from "@/modules/sound";
import { Switch } from "@medusajs/ui";
import type { ComponentPropsWithoutRef, FC } from "react";

type Props = {
  accountId: string;
  repliesPaused: boolean;
} & Pick<
  ComponentPropsWithoutRef<typeof Switch>,
  "id" | "size" | "aria-label" | "className"
>;

/**
 * Turns the agent's replies on this channel on or off. Shared by the
 * channel page header and the Kênh list cards; the change shows at once and
 * rolls back with a toast if it fails.
 */
export const AccountRepliesSwitch: FC<Props> = ({
  accountId,
  repliesPaused,
  ...props
}) => {
  const setPaused = useUpdateRepliesPaused(accountId);
  const playSound = useUISound();
  const isOn = !repliesPaused;

  return (
    <Switch
      {...props}
      checked={isOn}
      disabled={setPaused.isPending}
      onCheckedChange={() =>
        setPaused.mutate(isOn, {
          onSuccess: () => !isOn && playSound("toggle-on"),
        })
      }
    />
  );
};
