import { ArrowPath } from "@medusajs/icons";
import { Button } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useRetryToolAuth } from "../../../hooks/use-retry-tool-auth";

type Props = { toolId: string };

/** Xác thực lại right on the row: the same sign-in as the tool page's. */
export const ToolReauthButton: FC<Props> = ({ toolId }) => {
  const { t } = useTranslation();
  const { retry, isPending } = useRetryToolAuth();

  return (
    <Button
      size="small"
      variant="secondary"
      className="relative z-10"
      isLoading={isPending}
      onClick={(event) => {
        // The row (a link on phones) opens the tool; the button only signs in.
        event.preventDefault();
        event.stopPropagation();
        retry(toolId);
      }}
    >
      <ArrowPath />
      {t("tools.chatbotTab.reauth")}
    </Button>
  );
};
