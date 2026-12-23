import {
  useUpdateMarketingSend,
  type MarketingSendListResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { Label, Switch, clx, toast, usePrompt } from "@medusajs/ui";
import type { FC, MouseEvent } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  send: Pick<MarketingSendListResponseDto, "id" | "name" | "active">;
  className?: string;
};

/**
 * Đang chạy / Đã dừng for an auto-send, right on its row or card. Stopping
 * asks first, as the old Tắt tự gửi menu item did; turning back on does not.
 */
export const SendActiveSwitch: FC<Props> = ({ send, className }) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const { workspaceSlug } = useWorkspaceParams();
  const { mutateAsync, isPending } = useUpdateMarketingSend(
    workspaceSlug,
    send.id,
  );
  const switchId = `send-active-${send.id}`;

  const toggle = async () => {
    if (send.active) {
      const confirmed = await prompt({
        title: t("marketing.sends.turnOff.title", { name: send.name }),
        description: t("marketing.sends.turnOff.description"),
        confirmText: t("marketing.sends.turnOff.action"),
        cancelText: t("actions.cancel"),
      });
      if (!confirmed) return;
    }

    try {
      await mutateAsync({ active: !send.active });
      toast.success(
        t(
          send.active
            ? "marketing.sends.turnOff.done"
            : "marketing.sends.turnOn.done",
        ),
      );
    } catch (error) {
      toast.error(readApiError(error).message ?? t("marketing.sends.error"));
    }
  };

  // The row and the card link to the send; a tap here only flips it.
  const stay = (event: MouseEvent) => event.stopPropagation();

  return (
    <div className={clx("flex items-center gap-x-2", className)}>
      <Switch
        id={switchId}
        checked={send.active}
        disabled={isPending}
        onCheckedChange={toggle}
        onClick={stay}
      />
      <Label
        htmlFor={switchId}
        size="small"
        className="whitespace-nowrap"
        onClick={stay}
      >
        {t(
          send.active
            ? "marketing.sends.state.RUNNING"
            : "marketing.sends.state.STOPPED",
        )}
      </Label>
    </div>
  );
};
