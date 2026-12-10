import "@/styles/chat-bubble.css";
import {
  ArrowPath,
  ArrowUturnLeft,
  ExclamationCircle,
  FaceSmile,
  Sparkle2Solid,
} from "@medusajs/icons";
import { IconButton, Text, Tooltip, clx, toast } from "@medusajs/ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
  Message,
  MessageContent,
  ReactionPicker,
} from "@repo/ui/common-components";
import { AIChatSources } from "@/components/ai-chat/ai-chat-sources";
import { MessageReceipt } from "./message-receipt";
import { ToolTrace } from "@/components/ai-chat/tool-trace";
import type {
  MessageAuthorType,
  MessageGetResponseDto,
  ReactToMessageAction,
} from "@/hooks/api/conversations";
import type { ChatToolCall, MessageAttachment } from "@/types/chat-message";
import { useDate } from "@/hooks/use-date";
import { useLongPress } from "@/hooks/use-long-press";
import { formatRelativeTime } from "@/utils/formatters";
import { useMediaQuery } from "@/hooks/use-media-query";
import { FollowupBell } from "./followup-bell";
import { MessageActionsSheet } from "./message-actions-sheet";
import { MessageAttachments } from "./message-attachments";
import { MessageNoReply } from "./message-no-reply";
import { MessageQuote } from "./message-quote";
import { PostQuote } from "./post-quote";
import { POLICY_URL } from "./reaction-window";
import { SwipeToReply } from "./swipe-to-reply";

// Telegram's allowed-reaction set is a superset supported across the
// Messenger/Telegram/Zalo adapters we outbound-react through today.
const QUICK_REACTIONS = ["👍", "❤️", "🔥", "🎉", "😁", "😢"] as const;

// TODO: remove this once `pnpm generate:client` regenerates @repo/client
// to include the new `toolCalls` / `attachments` fields on
// MessageGetResponseDto. Until then, we cast at the read site to surface the
// fields added on the api side.
type MessageWithToolCalls = MessageGetResponseDto & {
  toolCalls?: ChatToolCall[];
  attachments?: MessageAttachment[];
};

interface Props {
  id?: string;
  message: MessageGetResponseDto;
  currentOperatorId?: string;
  /** The customer's name as the inbox shows it, for their own messages. */
  senderName?: string;
  onRetry?: (text: string, clientNonce: string) => void;
  /** When a reminder this message set up goes out. */
  followupAt?: string;
  onShowFollowup?: () => void;
  canReact?: boolean;
  /** False where the channel can't take a reaction back (Zalo). */
  canUnreact?: boolean;
  /**
   * Platform supports reactions (`canReact`) but Meta's 24h messaging window has
   * closed, so reacting would be rejected by policy — show a disabled affordance
   * with an explanatory tooltip instead of the picker (#248).
   */
  reactionWindowClosed?: boolean;
  onReact?: (
    messageId: string,
    emoji: string,
    action: ReactToMessageAction,
  ) => void;
  /** Quote this message in the reply box. Absent where the channel can't. */
  onReply?: (message: MessageGetResponseDto) => void;
  /** Show whether the customer got or saw it (the newest message only). */
  showReceipt?: boolean;
}

const authorKey = (type: MessageAuthorType) => {
  switch (type) {
    case "USER":
      return "conversations.author.user" as const;
    case "BOT":
      return "conversations.author.bot" as const;
    case "OPERATOR":
      return "conversations.author.operator" as const;
  }
};

// Customer, bot and staff each get their own bubble (styles/chat-bubble.css).
const bubbleTone = (message: MessageGetResponseDto) =>
  message.direction === "INBOUND"
    ? "chat-bubble--customer"
    : message.authorType === "BOT"
      ? "chat-bubble--bot"
      : "chat-bubble--operator";

// Saved calls name the tool by its display name; an MCP call also has the
// action the agent ran, which is what the timeline shows, with the tool's
// name as its tag.
const toTraceCall = (call: ChatToolCall): ChatToolCall =>
  call.actionName
    ? { ...call, toolName: call.actionName, label: call.toolName }
    : call;

export const MessageBubble = ({
  id,
  message,
  currentOperatorId,
  senderName,
  onRetry,
  followupAt,
  onShowFollowup,
  canReact,
  canUnreact = false,
  reactionWindowClosed,
  onReact,
  onReply,
  showReceipt,
}: Props) => {
  const { t, i18n } = useTranslation();
  const { getFullDate } = useDate();
  const isTouch = useMediaQuery("(pointer: coarse)");
  const [pressed, setPressed] = useState<DOMRect | null>(null);
  const longPress = useLongPress((el) =>
    setPressed(el.getBoundingClientRect()),
  );
  const isInbound = message.direction === "INBOUND";
  const isFailed = message.status === "FAILED";
  const isPending = message.status === "PENDING";
  const clientNonce = (message as A)._clientNonce as string | undefined;
  const author = (message as A).author as
    { id: string; name: string } | undefined;
  const { toolCalls = [], attachments } = message as MessageWithToolCalls;
  const { knowledgeCount, sources = [] } = message;
  const storyReply = message.replyTo?.kind === "story";
  // A story goes above the words that answer it, as Instagram shows it.
  const stories = attachments?.filter((a) => a.type === "story");
  const others = attachments?.filter((a) => a.type !== "story");
  const showTrace =
    message.authorType === "BOT" && (toolCalls.length > 0 || !!knowledgeCount);

  // Group reactions by emoji for the chip row. All operators react as the one
  // account, which holds one reaction: any operator's chip is highlighted.
  const reactionGroups = Object.values(
    (message.reactions ?? []).reduce<
      Record<string, { emoji: string; count: number; byOperators: boolean }>
    >((acc, r) => {
      const entry = acc[r.emoji] ?? {
        emoji: r.emoji,
        count: 0,
        byOperators: false,
      };
      entry.count += 1;
      if (r.actorType === "operator") entry.byOperators = true;
      acc[r.emoji] = entry;
      return acc;
    }, {}),
  );

  // Where the account can't take a reaction back, it can't swap it either.
  const operatorsReacted = reactionGroups.some((g) => g.byOperators);
  const locked = operatorsReacted && !canUnreact;

  const handleReact = (emoji: string) => {
    if (!onReact || locked) return;
    const ours = reactionGroups.find((g) => g.emoji === emoji)?.byOperators;
    onReact(message.id, emoji, ours ? "unreact" : "react");
  };

  const displayName =
    author?.id && currentOperatorId && author.id === currentOperatorId
      ? t("conversations.author.you")
      : message.authorType === "USER" && senderName
        ? senderName
        : (author?.name ?? t(authorKey(message.authorType)));

  // INBOUND (end user) → left side uses "assistant" role in the shared component
  // OUTBOUND (operator/bot) → right side uses "user" role
  const role = isInbound ? "assistant" : "user";

  const reactTrigger =
    !canReact || locked ? null : reactionWindowClosed ? (
      <Tooltip
        content={
          <span>
            {t("conversations.reactions.windowClosedTooltip")}{" "}
            <a
              href={POLICY_URL}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {t("conversations.reactions.policyLink")}
            </a>
          </span>
        }
      >
        <IconButton
          size="2xsmall"
          variant="transparent"
          aria-disabled
          onClick={(e) => e.preventDefault()}
          aria-label={t("conversations.reactions.windowClosed")}
          className="cursor-not-allowed opacity-0 transition-opacity group-focus-within/message:opacity-40 group-hover/message:opacity-40"
        >
          <FaceSmile />
        </IconButton>
      </Tooltip>
    ) : (
      <ReactionPicker
        quickReactions={QUICK_REACTIONS}
        onSelect={handleReact}
        align={isInbound ? "start" : "end"}
        className="opacity-0 transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100 data-[popup-open]:opacity-100"
        triggerLabel={t("conversations.reactions.addReaction")}
        quickReactLabel={(emoji) =>
          t("conversations.reactions.quickReact", { emoji })
        }
        moreLabel={t("conversations.reactions.more")}
        searchPlaceholder={t("general.emojiSearch")}
        noResultsLabel={t("general.emojiNoResults")}
        loadingLabel={t("general.emojiLoading")}
      />
    );

  // Only a message the platform has can be quoted there.
  const reply =
    onReply && message.externalId && !isPending
      ? () => onReply(message)
      : undefined;
  const reactable = !!canReact && !reactionWindowClosed && !!onReact && !locked;
  const copy = message.text
    ? () =>
        navigator.clipboard
          ?.writeText(message.text ?? "")
          .then(() => toast.success(t("conversations.reply.copied")))
          .catch(() => undefined)
    : undefined;
  const hasActions = !!reply || reactable || !!copy;

  const replyTrigger = reply && (
    <Tooltip content={t("conversations.reply.action")}>
      <IconButton
        size="2xsmall"
        variant="transparent"
        onClick={reply}
        aria-label={t("conversations.reply.action")}
        className="opacity-0 transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100"
      >
        <ArrowUturnLeft />
      </IconButton>
    </Tooltip>
  );

  const bubble = message.text ? (
    <MessageContent
      className={clx(
        "chat-bubble whitespace-pre-wrap",
        bubbleTone(message),
        isPending && "opacity-70",
        isFailed && "chat-bubble--failed opacity-80",
      )}
    >
      {message.text}
    </MessageContent>
  ) : (
    <MessageAttachments
      attachments={attachments}
      align={isInbound ? "start" : "end"}
      storyReply={storyReply}
    />
  );

  const row = (
    <div
      className={clx(
        // Positioned so the bubble paints over the quote it tucks into.
        "relative flex w-full items-center gap-1",
        isInbound ? "justify-start" : "justify-end",
      )}
      {...(hasActions && longPress)}
    >
      {!isInbound && replyTrigger}
      {!isInbound && reactTrigger}
      {bubble}
      {isInbound && reactTrigger}
      {isInbound && replyTrigger}
    </div>
  );

  return (
    <Message from={role} id={id}>
      {showTrace && (
        // The bot's turn opens with what it did, then who replied, then the
        // reply. Sized to its content on the bot's side.
        <div className="max-w-[80%]">
          <ToolTrace
            toolCalls={toolCalls.map(toTraceCall)}
            knowledgeCount={knowledgeCount}
            running={false}
          />
          <AIChatSources sources={sources} />
        </div>
      )}
      <div
        className={clx(
          "text-ui-fg-muted flex items-center gap-x-1.5",
          !isInbound && "justify-end",
        )}
      >
        {message.authorType === "BOT" && <Sparkle2Solid />}
        <Text size="xsmall" weight="plus">
          {displayName}
        </Text>
        <Tooltip
          content={getFullDate({ date: message.dateSent, includeTime: true })}
        >
          <Text size="xsmall" asChild>
            <time dateTime={message.dateSent}>
              {formatRelativeTime(message.dateSent, i18n.language)}
            </time>
          </Text>
        </Tooltip>
        {followupAt && onShowFollowup && (
          <FollowupBell scheduledAt={followupAt} onClick={onShowFollowup} />
        )}
      </div>
      {message.replyTo?.kind === "message" && (
        <MessageQuote
          replyTo={message.replyTo}
          align={isInbound ? "start" : "end"}
        />
      )}
      {message.replyTo?.kind === "post" && (
        <PostQuote replyTo={message.replyTo} />
      )}
      {message.text && (
        <MessageAttachments
          attachments={stories}
          align={isInbound ? "start" : "end"}
          storyReply={storyReply}
        />
      )}
      {/* The picker and Reply sit on the bubble's inner side so they never
          get pushed against the viewport edge. */}
      {reply && isTouch ? (
        <SwipeToReply align={isInbound ? "start" : "end"} onReply={reply}>
          {row}
        </SwipeToReply>
      ) : (
        row
      )}
      {pressed && (
        <MessageActionsSheet
          anchor={pressed}
          align={isInbound ? "start" : "end"}
          quickReactions={reactable ? QUICK_REACTIONS : undefined}
          onReact={handleReact}
          onReply={reply}
          onCopy={copy}
          onClose={() => setPressed(null)}
        >
          {bubble}
        </MessageActionsSheet>
      )}
      {message.text && (
        <MessageAttachments
          attachments={others}
          align={isInbound ? "start" : "end"}
        />
      )}
      {message.noReply && <MessageNoReply reason={message.noReply.reason} />}
      {reactionGroups.length > 0 && (
        <div
          className={clx(
            "flex flex-wrap items-center gap-1",
            !isInbound && "flex-row-reverse",
          )}
        >
          {reactionGroups.map((g) => {
            const chipClass = clx(
              "txt-compact-xsmall transition-fg flex items-center gap-1 rounded-full border px-2 py-0.5",
              g.byOperators
                ? "bg-ui-bg-interactive border-ui-border-interactive text-ui-fg-on-color"
                : "bg-ui-bg-base border-ui-border-base text-ui-fg-subtle",
            );
            const content = (
              <>
                <span>{g.emoji}</span>
                <span>{g.count}</span>
              </>
            );
            // Nothing to toggle where the account's reaction is final.
            return locked ? (
              <span key={g.emoji} className={chipClass}>
                {content}
              </span>
            ) : (
              <button
                key={g.emoji}
                type="button"
                onClick={() => handleReact(g.emoji)}
                aria-label={t("conversations.reactions.toggle", {
                  emoji: g.emoji,
                })}
                className={clx(
                  chipClass,
                  !g.byOperators && "hover:bg-ui-bg-base-hover",
                )}
              >
                {content}
              </button>
            );
          })}
        </div>
      )}
      {isFailed && (
        <Marker className="text-ui-fg-error">
          <MarkerIcon className="text-ui-fg-error">
            <ExclamationCircle />
          </MarkerIcon>
          <MarkerContent>{t("conversations.composer.failed")}</MarkerContent>
          {onRetry && clientNonce && message.text && (
            <IconButton
              size="2xsmall"
              variant="transparent"
              onClick={() => onRetry(message.text ?? "", clientNonce)}
              aria-label={t("conversations.composer.retry")}
            >
              <ArrowPath />
            </IconButton>
          )}
        </Marker>
      )}
      {showReceipt &&
        !isInbound &&
        // Staff replies imported from the platform carry no status: sent.
        (!message.status || message.status === "SENT") && (
          <MessageReceipt receipt={message.receipt} />
        )}
    </Message>
  );
};
