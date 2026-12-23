import { CustomerAvatar } from "@/components/common/customer-avatar";
import { useWaitingConversations } from "@/hooks/api/conversations";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { senderLabel } from "@/routes/conversations/sender-label";
import { Text } from "@medusajs/ui";
import { IconMessageCircleUser } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { WAITING_PREVIEW } from "../../constants";
import { useWaitDuration } from "../../hooks/use-wait-duration";
import { AttentionTile } from "./attention-tile";

/** One letter fits a small avatar: the given name's, which Vietnamese
 * names put last. */
const initial = (name: string) =>
  name.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() || "?";

/** "Khách chờ bạn": the faces of who waits longest, how many more, and how
 * long the first has waited. */
export const WaitingTile: FC<{ count: number; className?: string }> = ({
  count,
  className,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const waitFor = useWaitDuration();
  const { data: rows = [] } = useWaitingConversations(WAITING_PREVIEW);
  const longest = waitFor(rows[0]?.lastMessageAt);
  const more = count - rows.length;

  return (
    <AttentionTile
      icon={IconMessageCircleUser}
      tone="orange"
      title={t("dashboard.needsAttention.waiting.title")}
      count={count}
      action={{
        label: t("dashboard.needsAttention.waiting.action"),
        // Hội thoại with its "Chờ bạn" filter on (conversation-list-filters).
        to: `/${workspaceSlug}/${ROUTES.Conversations}?conv_waiting=1`,
      }}
      className={className}
    >
      {rows.length > 0 ? (
        <div className="flex items-center gap-x-2">
          <div className="flex -space-x-1.5">
            {rows.map((row) => (
              <CustomerAvatar
                key={row.id}
                size="xsmall"
                variant="rounded"
                photo={row.senderAvatar}
                seed={row.customerId ?? row.id}
                fallback={initial(senderLabel(row, t))}
                className="ring-ui-bg-base ring-2"
              />
            ))}
            {more > 0 && (
              <span className="bg-ui-bg-component txt-compact-xsmall-plus text-ui-fg-subtle ring-ui-bg-base relative flex h-6 min-w-6 items-center justify-center rounded-full px-1 ring-2 tabular-nums">
                {t("dashboard.needsAttention.waiting.more", { count: more })}
              </span>
            )}
          </div>
          {longest && (
            <Text size="small" className="text-ui-fg-subtle">
              {t("dashboard.needsAttention.waiting.longest", {
                duration: longest,
              })}
            </Text>
          )}
        </div>
      ) : (
        <Text size="small" className="text-ui-fg-subtle tabular-nums">
          {t("dashboard.needsAttention.waiting.count", { count })}
        </Text>
      )}
    </AttentionTile>
  );
};
