import { CustomerAvatar } from "@/components/common/customer-avatar";
import { Dither } from "@/components/common/dither/dither";
import type { FollowupListResponseDto } from "@/hooks/api/followups";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import {
  PlatformIcon,
  type AccountType,
} from "@/components/platform-icon/platform-icon";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-name-cell";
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
  /** Name the agent that sends it: only worth a column with 2+ agents. */
  showAgent?: boolean;
};

/** One reminder: when, who, what the bot will say, and a way into the chat. */
export const FollowupRow: FC<Props> = ({ item, upcoming, showAgent }) => {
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

  const failed = item.status === "FAILED";

  return (
    <li
      className={clx(
        // Phone (Doop 09c): time | customer | Mở chat, then the message,
        // the agent with the countdown, and a send error, under the name.
        "relative isolate grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 px-3 py-2.5 max-sm:first:rounded-t-lg max-sm:last:rounded-b-lg sm:gap-x-4 sm:gap-y-1 sm:px-6 sm:py-3",
        showAgent
          ? "sm:grid-cols-[6rem_13rem_minmax(0,1fr)_10rem_minmax(9rem,14rem)_auto]"
          : "sm:grid-cols-[6rem_13rem_minmax(0,1fr)_minmax(9rem,16rem)_auto]",
      )}
    >
      {failed && (
        <Dither
          tone="red"
          cx="0"
          cy="100%"
          rx={76}
          ry={72}
          className="sm:hidden"
        />
      )}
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
        className="text-ui-fg-subtle col-span-2 col-start-2 line-clamp-2 max-sm:order-4 sm:col-span-1 sm:col-start-auto sm:truncate"
        title={item.reason}
      >
        {item.prompt || item.reason}
      </Text>

      {/* One line on a phone (agent left, state right, the reason below);
          two columns on a computer. */}
      <div className="col-span-2 col-start-2 flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 max-sm:order-5 sm:contents">
        {showAgent && (
          <ChatbotNameCell
            name={item.chatbot.name}
            avatar={item.chatbot.avatar}
            size="small"
            className="min-w-0"
          />
        )}
        <div className="flex min-w-0 flex-col items-start gap-y-0.5 max-sm:contents">
          {upcoming && item.status === "SCHEDULED" ? (
            <Text
              size="small"
              className={clx(
                "whitespace-nowrap",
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
                <FollowupOutcome
                  reason={item.outcomeReason}
                  failed={failed}
                  className="max-sm:order-last max-sm:w-full"
                />
              )}
            </>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-x-1 max-sm:order-3 max-sm:col-start-3 max-sm:row-start-1">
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
