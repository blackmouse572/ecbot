import type { MarketingSendListResponseDto } from "@/hooks/api/marketing-sends";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { SquareTwoStack } from "@medusajs/icons";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { copySendPath } from "../utils";

/** A campaign row's ⋯ menu: Nhân bản. On and off is the switch on the row. */
export const SendRowActions: FC<{ send: MarketingSendListResponseDto }> = ({
  send,
}) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();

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
            ],
          },
        ]}
      />
    </div>
  );
};
