import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Alert, Button } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/** The plan's channel slots are used up: says so and links to the plan page. */
export const ChannelLimitAlert: FC<{ limit: number }> = ({ limit }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  return (
    <Alert variant="warning">
      <div className="flex items-center justify-between gap-x-4">
        <span>{t("accounts.create.platform.limitReached", { limit })}</span>
        <Button size="small" variant="secondary" className="shrink-0" asChild>
          <Link to={`/${workspaceSlug}/${ROUTES.Settings}/billing`}>
            {t("accounts.create.platform.upgrade")}
          </Link>
        </Button>
      </div>
    </Alert>
  );
};
