import { useToolLogo, type ToolListResponseDto } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ToolLogo } from "@/routes/tools/components/tool-logo";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ConnectionRow } from "./connection-row";

type Props = { tool: ToolListResponseDto; primary?: boolean };

/** A tool whose sign-in ran out: the fix is signing in again on its page. */
export const ToolConnectionRow: FC<Props> = ({ tool, primary }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { logo, isLoading } = useToolLogo(workspaceSlug ?? "", tool);
  const name = tool.displayName || tool.name;

  return (
    <ConnectionRow
      logo={
        <ToolLogo name={name} logo={logo} isLoading={isLoading} size="xsmall" />
      }
      name={name}
      problem={t(
        tool.status === "REVOKED"
          ? "dashboard.needsAttention.connections.toolRevoked"
          : "dashboard.needsAttention.connections.toolExpired",
      )}
      action={{
        label: t("dashboard.needsAttention.connections.signIn"),
        to: `/${workspaceSlug}/${ROUTES.Tools}/${tool.id}`,
      }}
      primary={primary}
    />
  );
};
