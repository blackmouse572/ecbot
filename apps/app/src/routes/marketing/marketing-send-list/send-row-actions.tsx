import {
  useUpdateMarketingSend,
  type MarketingSendListResponseDto,
} from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { PauseSolid, PlaySolid, SquareTwoStack } from "@medusajs/icons";
import { toast, usePrompt } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { copySendPath } from "../utils";

/** A campaign row's ⋯ menu: Nhân bản, and Tắt / Bật lại for an auto-send. */
export const SendRowActions: FC<{ send: MarketingSendListResponseDto }> = ({
  send,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const prompt = usePrompt();
  const { workspaceSlug } = useWorkspaceParams();
  const { mutateAsync } = useUpdateMarketingSend(workspaceSlug, send.id);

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

  return (
    <div className="flex justify-end">
      <ActionMenu
        groups={[
          {
            actions: [
              {
                icon: <SquareTwoStack />,
                label: t("marketing.sends.duplicate.action"),
                onClick: () => navigate(copySendPath(workspaceSlug, send.id)),
              },
              ...(send.mode === "AUTO"
                ? [
                    {
                      icon: send.active ? <PauseSolid /> : <PlaySolid />,
                      label: t(
                        send.active
                          ? "marketing.sends.turnOff.action"
                          : "marketing.sends.turnOn.action",
                      ),
                      onClick: toggle,
                    },
                  ]
                : []),
            ],
          },
        ]}
      />
    </div>
  );
};
