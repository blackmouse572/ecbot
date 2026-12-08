import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Alert, Button } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/**
 * The plan's channel slots are used up: says so and links to the plan page.
 * `reconnect` is the wording for a page that still lets an existing channel
 * link again (the API allows that), so only new channels need the upgrade.
 */
export const ChannelLimitAlert: FC<{ limit: number; reconnect?: boolean }> = ({
  limit,
  reconnect = false,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  return (
    <Alert variant="warning">
      <div className="flex items-center justify-between gap-x-4">
        <span>
          {t(
            reconnect
              ? "accounts.create.connect.limitReached"
              : "accounts.create.platform.limitReached",
            { limit },
          )}
        </span>
        <Button size="small" variant="secondary" className="shrink-0" asChild>
          <Link to={`/${workspaceSlug}/${ROUTES.Settings}/billing`}>
            {t("accounts.create.platform.upgrade")}
          </Link>
        </Button>
      </div>
    </Alert>
  );
};
