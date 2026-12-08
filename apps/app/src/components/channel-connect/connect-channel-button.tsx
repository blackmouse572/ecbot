import { useChannelQuota } from "@/hooks/api";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { PlusMini } from "@medusajs/icons";
import { Button, Tooltip } from "@medusajs/ui";
import type { ComponentProps, FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type ConnectChannelButtonProps = Pick<
  ComponentProps<typeof Button>,
  "size" | "variant"
> & {
  /** Link target; the workspace's connect-channel page by default. */
  to?: string;
  children?: ReactNode;
};

/**
 * Opens the connect-channel page of the current workspace. Once the plan's
 * channel slots are used up it is disabled, with the reason on hover.
 */
export const ConnectChannelButton: FC<ConnectChannelButtonProps> = ({
  size = "small",
  variant = "secondary",
  to,
  children,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { full, limit } = useChannelQuota();
  const label = children ?? (
    <>
      <PlusMini />
      {t("actions.connectChannel")}
    </>
  );

  if (full) {
    return (
      <Tooltip
        content={t("accounts.create.platform.limitReached", { limit })}
        maxWidth={280}
      >
        <span tabIndex={0}>
          <Button size={size} variant={variant} disabled>
            {label}
          </Button>
        </span>
      </Tooltip>
    );
  }

  return (
    <Button size={size} variant={variant} asChild>
      <Link to={to ?? `/${workspaceSlug}/${ROUTES.Accounts}/create`}>
        {label}
      </Link>
    </Button>
  );
};
