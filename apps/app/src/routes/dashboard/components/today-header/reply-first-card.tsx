import { CustomerAvatar } from "@/components/common/customer-avatar";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { useWaitingConversations } from "@/hooks/api/conversations";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { handoffReasonLabel } from "@/routes/conversations/handoff-reason-label";
import { senderLabel } from "@/routes/conversations/sender-label";
import { Button, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { WAITING_PREVIEW } from "../../constants";
import { useWaitDuration } from "../../hooks/use-wait-duration";

/** One letter fits a small avatar: the given name's, which Vietnamese
 * names put last. */
const initial = (name: string) =>
  name.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() || "?";

/** "Nên trả lời trước": the Chờ bạn customer who has waited longest, why the
 * bot passed them on, and one tap to answer. Hidden when nobody waits. */
export const ReplyFirstCard: FC = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const waitFor = useWaitDuration();
  const { data: rows = [] } = useWaitingConversations(WAITING_PREVIEW);
  const first = rows[0];

  if (!first) return null;

  const name = senderLabel(first, t);
  const reason = handoffReasonLabel(first.handoffReason, t);
  const waited = waitFor(first.lastMessageAt);

  return (
    <div className="bg-ui-bg-base shadow-elevation-card-rest animate-reveal flex w-full flex-col gap-y-2 rounded-lg p-3 md:max-w-md">
      <Text size="xsmall" className="text-ui-fg-muted">
        {t("dashboard.today.replyFirst.title")}
      </Text>
      <div className="flex items-center gap-x-3">
        <div className="relative shrink-0">
          <CustomerAvatar
            size="small"
            variant="rounded"
            photo={first.senderAvatar}
            seed={first.customerId ?? first.id}
            fallback={initial(name)}
          />
          <PlatformIcon
            type={first.account?.type}
            size={14}
            className="ring-ui-bg-base absolute -bottom-0.5 -right-0.5 rounded-full ring-2"
          />
        </div>
        <div className="min-w-0 flex-1">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="truncate"
          >
            {name}
          </Text>
          <Text
            size="xsmall"
            leading="compact"
            className="text-ui-fg-subtle truncate"
          >
            {waited && (
              <span className="text-ui-tag-orange-text">
                {t("dashboard.today.replyFirst.waited", { duration: waited })}
              </span>
            )}
            {waited && reason && " · "}
            {reason && <span>{reason}</span>}
          </Text>
        </div>
        <Button size="small" asChild>
          <Link to={`/${workspaceSlug}/${ROUTES.Conversations}/${first.id}`}>
            {t("dashboard.today.replyFirst.action")}
          </Link>
        </Button>
      </div>
    </div>
  );
};
