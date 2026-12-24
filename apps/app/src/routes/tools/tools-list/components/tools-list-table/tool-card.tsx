import { Dither } from "@/components/common/dither/dither";
import { useToolLogo, type ToolListResponseDto } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { TOOL_STATUS_COLOR } from "../../../constants";
import { ToolLogo } from "../../../components/tool-logo";
import { ToolReauthButton } from "./tool-reauth-button";
import { toolSource } from "./tool-source";

type Props = { tool: ToolListResponseDto };

/**
 * One tool on a phone (Doop 08h): logo, name and how many agents use it, then
 * where it comes from. A tool that needs a sign-in shows its state and
 * Xác thực lại over an orange dither instead. The card brings its own
 * link, so the list must not wrap it in one.
 */
export const ToolCard: FC<Props> = ({ tool }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { logo, isLoading } = useToolLogo(workspaceSlug, tool);
  const { ready, host } = toolSource(tool);
  const name = tool.displayName ?? tool.name;
  const needsAuth = tool.status === "NEEDS_REAUTH";
  const statusKey = tool.status.toLowerCase().replace(/_/g, "");

  const used = tool.chatbotCount
    ? t("tools.list.usedBy", { count: tool.chatbotCount })
    : t("tools.list.notUsed");
  // The state takes the top right, so how many agents use it moves down.
  const source = [
    t(ready ? "tools.list.source.ready" : "tools.list.source.custom"),
    host,
    needsAuth || tool.status !== "ACTIVE" ? used : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="relative isolate -m-3 flex flex-col gap-y-1 rounded-lg p-3">
      {/* 08h draws 56 x 42 beside a 32px logo; the app's 28px logo starts
          the source line 4px sooner, so the dither stops 6px sooner. */}
      {needsAuth && <Dither tone="orange" cx="0" cy="100%" rx={50} ry={42} />}
      <div className="flex min-w-0 items-center gap-x-2">
        <ToolLogo name={name} logo={logo} isLoading={isLoading} size="small" />
        {/* The card's own link, stretched over it: Xác thực lại sits above
            it, never inside it. */}
        <Link
          to={tool.id}
          className="txt-compact-small-plus min-w-0 flex-1 truncate outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:shadow-borders-focus"
        >
          {name}
        </Link>
        {tool.status === "ACTIVE" ? (
          <Text
            size="xsmall"
            className={
              tool.chatbotCount ? "text-ui-fg-subtle" : "text-ui-fg-muted"
            }
          >
            {used}
          </Text>
        ) : (
          <StatusBadge
            color={TOOL_STATUS_COLOR[tool.status] ?? "grey"}
            className="whitespace-nowrap"
          >
            {t(`tools.list.filters.statusOptions.${statusKey}`)}
          </StatusBadge>
        )}
      </div>
      <div className="text-ui-fg-subtle txt-compact-xsmall flex min-w-0 items-center justify-between gap-x-2 pl-9">
        <span className="truncate">{source}</span>
        {needsAuth && (
          <div className="relative z-10 shrink-0">
            <ToolReauthButton toolId={tool.id} />
          </div>
        )}
      </div>
    </div>
  );
};
