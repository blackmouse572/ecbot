import { CustomerAvatar } from "@/components/common/customer-avatar";
import { Text, Tooltip, clx } from "@medusajs/ui";
import { Link as LinkIcon } from "@medusajs/icons";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { listSearch } from "./conversation-list-filters";
import { useTranslation } from "react-i18next";
import type { ConversationGetResponseDto } from "@/hooks/api/conversations";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { senderLabel } from "../sender-label";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { StatusPill, resolveState } from "../components/status-pill";
import { handoffReasonLabel as reasonLabel } from "../handoff-reason-label";

interface Props {
  conversation: ConversationGetResponseDto;
  basePath: string;
  isActive: boolean;
  hasNewHandoff: boolean;
  showChatbot: boolean;
  hasMergeSuggestion?: boolean;
}

const formatTimestamp = (locale: string, iso?: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return sameDay
    ? date.toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
      })
    : date.toLocaleDateString(locale, {
        day: "numeric",
        month: "short",
        // The year only when it isn't this one.
        ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
      });
};

const fallbackInitials = (id: string) =>
  id
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 2)
    .toUpperCase() || "??";

export const ConversationListItem = ({
  conversation,
  basePath,
  isActive,
  hasNewHandoff,
  showChatbot,
  hasMergeSuggestion,
}: Props) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { search } = useLocation();
  const open = () =>
    navigate(`${basePath}/${conversation.id}${listSearch(search)}`);
  const { workspaceSlug } = useWorkspaceParams();
  const senderName = senderLabel(conversation as A, t);
  const senderAvatar = (conversation as A).senderAvatar as string | undefined;
  const account = conversation.account as A;
  const accountName = account?.name ?? account?.externalId ?? "";
  const handoffReasonLabel = reasonLabel(conversation.handoffReason, t);
  const chatbot = (conversation as A).chatbot as
    { id?: string; name?: string } | undefined;
  const unreadCount = ((conversation as A).unreadCount as number) ?? 0;
  // "Bot active" is the normal state, so only the rows that need a person
  // carry a status line and stand out from the rest.
  const showStatus = resolveState(conversation) !== "botActive";

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") open();
      }}
      className={clx(
        "border-ui-border-base flex items-start gap-x-3 border-b px-4 py-3.5 transition-colors",
        // The open row is already selected, so no hover or pointer cursor.
        isActive
          ? "bg-ui-bg-base shadow-elevation-card-rest border-l-ui-fg-interactive"
          : "hover:bg-ui-bg-component-hover cursor-pointer",
      )}
    >
      <div className="relative shrink-0">
        <CustomerAvatar
          variant="rounded"
          size="small"
          photo={senderAvatar}
          seed={conversation.customerId ?? conversation.id}
          fallback={fallbackInitials(senderName)}
        />
        {hasNewHandoff && (
          <span className="bg-ui-tag-orange-bg ring-ui-bg-subtle absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2" />
        )}
        <PlatformIcon
          type={(conversation.account as A)?.type}
          size={14}
          className="ring-ui-bg-subtle absolute -bottom-0.5 -right-0.5 ring-2"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-y-1">
        <div className="flex items-baseline justify-between gap-x-2">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="truncate flex items-center gap-x-1"
          >
            {senderName}
            {hasMergeSuggestion && (
              <Tooltip
                content={t("conversations.list.row.mergeSuggestionBadge")}
              >
                <span
                  aria-label={t("conversations.list.row.mergeSuggestionBadge")}
                  className="text-ui-fg-muted inline-flex"
                >
                  <LinkIcon />
                </span>
              </Tooltip>
            )}
          </Text>
          <Text size="xsmall" className="text-ui-fg-muted shrink-0">
            {formatTimestamp(
              i18n.language,
              conversation.lastMessageAt ?? conversation.updatedAt,
            )}
          </Text>
        </div>
        <div className="flex min-w-0 items-center gap-x-2">
          {/* Plain text: a link here stole clicks meant for the row. */}
          {accountName && (
            <Text size="xsmall" className="text-ui-fg-subtle truncate">
              {accountName}
            </Text>
          )}
          {showChatbot &&
            chatbot?.name &&
            (chatbot.id ? (
              <Link
                to={`/${workspaceSlug}/chatbot/${chatbot.id}`}
                onClick={(e) => e.stopPropagation()}
                className="txt-compact-xsmall text-ui-fg-muted hover:text-ui-fg-base truncate transition-colors"
              >
                {chatbot.name}
              </Link>
            ) : (
              <Text size="xsmall" className="text-ui-fg-muted truncate">
                {chatbot.name}
              </Text>
            ))}
          {unreadCount > 0 && !showStatus && (
            <UnreadCount count={unreadCount} />
          )}
        </div>
        {showStatus && (
          <div className="flex min-w-0 items-center gap-x-2 pt-0.5">
            <StatusPill conversation={conversation} />
            {handoffReasonLabel && (
              <Tooltip content={handoffReasonLabel} maxWidth={260}>
                <Text
                  size="xsmall"
                  className="text-ui-fg-muted min-w-0 flex-1 truncate"
                >
                  {handoffReasonLabel}
                </Text>
              </Tooltip>
            )}
            {unreadCount > 0 && <UnreadCount count={unreadCount} />}
          </div>
        )}
      </div>
    </div>
  );
};

const UnreadCount = ({ count }: { count: number }) => (
  <span className="bg-ui-tag-blue-bg text-ui-tag-blue-text ml-auto flex shrink-0 h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none">
    {count > 99 ? "99+" : count}
  </span>
);
