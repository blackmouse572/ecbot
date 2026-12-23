import { CustomerAvatar } from "@/components/common/customer-avatar";
import type { FollowupListResponseDto } from "@/hooks/api/followups";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import {
  PlatformIcon,
  type AccountType,
} from "@/components/platform-icon/platform-icon";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { senderLabel } from "@/routes/conversations/sender-label";
import { formatRelativeTime } from "@/utils/formatters";
import { Button, Text, clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { nameInitials } from "../../utils";
import { FollowupCancelMenu } from "./followup-cancel-menu";
import { FollowupOutcome } from "./followup-outcome";
import { FollowupStatusBadge } from "./followup-status-badge";

type Props = {
  item: FollowupListResponseDto;
  /** A reminder still to go out: its send time and a countdown. Otherwise
   * the time it ran and what happened. */
  upcoming: boolean;
};

/** One reminder: when, who, what the bot will say, and a way into the chat. */
export const FollowupRow: FC<Props> = ({ item, upcoming }) => {
  const { t, i18n } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();

  const name = senderLabel(
    {
      senderId: item.senderId,
      senderName: item.senderName,
      account: { type: item.channel ?? undefined },
    },
    t,
  );

  const channel = item.channel ? channelOf(item.channel as AccountType) : null;

  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[6rem_13rem_minmax(0,1fr)_minmax(9rem,16rem)_auto] sm:px-6">
      <Text size="small" weight="plus" className="tabular-nums">
        {getShortDate(
          upcoming ? item.scheduledAt : (item.firedAt ?? item.scheduledAt),
        )}
      </Text>

      <div className="flex min-w-0 items-center gap-x-3">
        <div className="relative shrink-0">
          <CustomerAvatar
            variant="rounded"
            size="small"
            photo={item.senderAvatar}
            seed={item.conversationId}
            fallback={nameInitials(name)}
          />
          <PlatformIcon
            type={item.channel as AccountType | null}
            size={14}
            className="ring-ui-bg-base absolute -bottom-0.5 -right-0.5 ring-2"
          />
        </div>
        <div className="flex min-w-0 flex-col">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="truncate"
          >
            {name}
          </Text>
          {channel && (
            <Text
              size="xsmall"
              leading="compact"
              className="text-ui-fg-subtle truncate"
            >
              {channel.label}
            </Text>
          )}
        </div>
      </div>

      <Text
        size="small"
        className="text-ui-fg-subtle order-4 col-span-full truncate sm:order-none sm:col-span-1"
        title={item.reason}
      >
        {item.prompt || item.reason}
      </Text>

      <div className="order-5 col-span-full flex min-w-0 items-center gap-x-2 sm:order-none sm:col-span-1">
        {upcoming && item.status === "SCHEDULED" ? (
          <Text
            size="small"
            className={clx(
              item.firesInMinutes < 60
                ? "text-ui-tag-orange-text"
                : "text-ui-fg-muted",
            )}
          >
            {formatRelativeTime(item.scheduledAt, i18n.language)}
          </Text>
        ) : item.status !== "COMPLETED" ? (
          <>
            <span data-status className="shrink-0 whitespace-nowrap">
              <FollowupStatusBadge status={item.status} />
            </span>
            {item.outcomeReason && (
              <FollowupOutcome reason={item.outcomeReason} />
            )}
          </>
        ) : null}
      </div>

      <div className="order-3 flex items-center gap-x-1 sm:order-none">
        <Button variant="transparent" size="small" asChild>
          <Link
            to={`/${workspaceSlug}/${ROUTES.Conversations}/${item.conversationId}`}
          >
            {t("followups.list.openChat")}
          </Link>
        </Button>
        {item.status === "SCHEDULED" ? (
          <FollowupCancelMenu followupId={item.followupId} />
        ) : (
          // Keeps "Mở chat" lined up with the rows that have a ⋯.
          <span aria-hidden className="w-7" />
        )}
      </div>
    </li>
  );
};
