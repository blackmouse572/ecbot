import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Skeleton } from "@medusajs/ui";
import { IconPlugConnectedX } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useBrokenConnections } from "../../hooks/use-broken-connections";
import { AttentionTile } from "./attention-tile";
import { ConnectionRow } from "./connection-row";
import { ToolConnectionRow } from "./tool-connection-row";

/** "Kết nối bị lỗi": channels and tools that stopped working, in one tile,
 * each row with its own fix. Those past the first rows are a link away:
 * channels on Kênh, tools on Công cụ. */
export const BrokenConnectionsTile: FC<{
  count: number;
  className?: string;
}> = ({ count, className }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { formatDate } = useDate();
  const { rows, left, isLoading } = useBrokenConnections();
  const base = `/${workspaceSlug}`;
  const moreLinks = [
    {
      count: left.accounts,
      to: `${base}/${ROUTES.Accounts}`,
      key: "dashboard.needsAttention.connections.moreChannels",
    },
    {
      count: left.tools,
      to: `${base}/${ROUTES.Tools}`,
      key: "dashboard.needsAttention.connections.moreTools",
    },
  ].filter((link) => !isLoading && link.count > 0);

  return (
    <AttentionTile
      icon={IconPlugConnectedX}
      tone="red"
      dither="red"
      title={t("dashboard.needsAttention.connections.title")}
      count={count}
      className={className}
    >
      <ul aria-busy={isLoading} className="flex w-full flex-col gap-y-2">
        {isLoading && rows.length === 0 && (
          <li>
            <Skeleton className="h-14 w-full rounded-lg" />
          </li>
        )}
        {rows.map((row, index) =>
          row.kind === "tool" ? (
            <ToolConnectionRow
              key={row.tool.id}
              tool={row.tool}
              primary={index === 0}
            />
          ) : (
            <ConnectionRow
              key={row.account.id}
              logo={<PlatformIcon type={row.account.type} size={20} />}
              name={row.account.name}
              problem={
                row.account.sendFailingSince
                  ? t("accounts.details.statuses.failing.since", {
                      time: formatDate(
                        new Date(row.account.sendFailingSince),
                        "HH:mm d/M",
                      ),
                    })
                  : t("dashboard.needsAttention.connections.blocked")
              }
              action={{
                label: t("dashboard.needsAttention.connections.reconnect"),
                to: `${base}/${ROUTES.Accounts}/${row.account.id}`,
              }}
              primary={index === 0}
            />
          ),
        )}
      </ul>
      {moreLinks.map((link) => (
        <Link
          key={link.to}
          to={link.to}
          className="txt-compact-small text-ui-fg-subtle hover:text-ui-fg-base px-1 transition-colors"
        >
          {t(link.key, { count: link.count })}
        </Link>
      ))}
    </AttentionTile>
  );
};
