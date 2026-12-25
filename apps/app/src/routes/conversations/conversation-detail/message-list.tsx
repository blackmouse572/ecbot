import { Text } from "@medusajs/ui";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerViewport,
  NoRecords,
  Skeleton,
} from "@repo/ui/common-components";
import type {
  ConversationHandoffBriefResponseDto,
  MessageGetResponseDto,
  ReactToMessageAction,
} from "@/hooks/api/conversations";
import { useConversationFollowups } from "@/hooks/api/followups";
import { useConversationArrivals } from "@/hooks/api/customer-arrivals";
import { ArrivalChatCard } from "@/components/customer-arrival/arrival-chat-card";
import { MessageBubble } from "./message-bubble";
import { SystemNote } from "./system-note";
import { HandoffBriefCard } from "./handoff-brief-card";
import { TeachBotCard } from "./teach-bot-card";
import { UnansweredMarker } from "./unanswered-marker";
import { briefAnchorId, unansweredMessages } from "./handoff-placement";
import { arrivalsByMessage } from "./arrival-placement";
import { IconMessage } from "@tabler/icons-react";

interface Props {
  conversationId?: string;
  messages: MessageGetResponseDto[];
  isLoading: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  onRetry: (text: string, clientNonce: string) => void;
  currentOperatorId?: string;
  /** The customer's name as the inbox shows it, for their own messages. */
  senderName?: string;
  canReact?: boolean;
  canUnreact?: boolean;
  reactionWindowClosed?: boolean;
  onReact?: (
    messageId: string,
    emoji: string,
    action: ReactToMessageAction,
  ) => void;
  onReply?: (message: MessageGetResponseDto) => void;
  /** Show a reminder in the customer panel. */
  onShowFollowup?: (followupId: string) => void;
  /** Set while the chat waits for staff after a handover. */
  handoff?: {
    at: string;
    reasonLabel?: string;
    brief?: ConversationHandoffBriefResponseDto | null;
  };
}

export const MessageList = ({
  conversationId,
  messages,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  onRetry,
  currentOperatorId,
  senderName,
  canReact,
  canUnreact,
  reactionWindowClosed,
  onReact,
  onReply,
  onShowFollowup,
  handoff,
}: Props) => {
  const { t } = useTranslation();
  const { followups } = useConversationFollowups(conversationId ?? "");
  const { arrivals } = useConversationArrivals(conversationId);
  const arrivalByMessage = useMemo(
    () => arrivalsByMessage(arrivals, messages),
    [arrivals, messages],
  );
  // The soonest reminder each message set up (the list comes soonest first).
  // The receipt sits under the newest message we sent, as in Messenger,
  // even after the customer replies. A failed send never left, so skip it.
  const newestId = [...messages]
    .reverse()
    .find((m) => m.direction === "OUTBOUND" && m.status !== "FAILED")?.id;
  const followupByMessage = useMemo(() => {
    const byMessage = new Map<string, (typeof followups)[number]>();

    for (const followup of followups) {
      const messageId = followup.triggerMessageId;

      if (messageId && !byMessage.has(messageId)) {
        byMessage.set(messageId, followup);
      }
    }

    return byMessage;
  }, [followups]);

  const briefAfterId = handoff?.brief
    ? briefAnchorId(messages, handoff.at)
    : undefined;
  // Dạy bot sits under the brief, or under the newest message without one.
  const teach = conversationId && (
    <TeachBotCard conversationId={conversationId} />
  );
  const brief = handoff?.brief && (
    <>
      <HandoffBriefCard
        brief={handoff.brief}
        handoffAt={handoff.at}
        reasonLabel={handoff.reasonLabel}
      />
      {teach}
    </>
  );
  // Flagged while staff are away, so questions after the handover stand out.
  const waiting = handoff ? unansweredMessages(messages) : [];
  const newestMessageId = messages.at(-1)?.id;

  // Load older messages when the reader scrolls near the top. The scroller
  // preserves position across the prepend so the view doesn't jump.
  const handleReachTop = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <MessageScroller>
      <MessageScrollerViewport onReachTop={handleReachTop}>
        <MessageScrollerContent>
          {isLoading ? (
            <div className="flex flex-col gap-y-3">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-8 w-2/3 self-end" />
              <Skeleton className="h-8 w-2/5" />
            </div>
          ) : (
            <>
              {isFetchingNextPage && (
                <div className="flex justify-center py-2">
                  <Text size="xsmall" className="text-ui-fg-muted">
                    {t("conversations.detail.loading")}
                  </Text>
                </div>
              )}
              {messages.length === 0 && (
                <NoRecords
                  title={t("conversations.detail.noMessages")}
                  message={t("conversations.detail.noMessagesHint")}
                  icon={<IconMessage />}
                />
              )}
              {briefAfterId === "" && brief}
              {messages.map((m) => (
                <MessageScrollerItem
                  key={m.id}
                  messageId={m.id}
                  scrollAnchor={m.direction === "OUTBOUND"}
                >
                  {arrivalByMessage.get(m.id)?.map((arrival) => (
                    <ArrivalChatCard key={arrival.id} arrival={arrival} />
                  ))}
                  {m.authorType === "SYSTEM" ? (
                    <SystemNote />
                  ) : (
                    <MessageBubble
                      id={`msg-${m.id}`}
                      message={m}
                      currentOperatorId={currentOperatorId}
                      senderName={senderName}
                      onRetry={onRetry}
                      followupAt={followupByMessage.get(m.id)?.scheduledAt}
                      onShowFollowup={() => {
                        const followup = followupByMessage.get(m.id);

                        if (followup) onShowFollowup?.(followup.followupId);
                      }}
                      showReceipt={m.id === newestId}
                      canReact={canReact}
                      canUnreact={canUnreact}
                      reactionWindowClosed={reactionWindowClosed}
                      onReact={onReact}
                      onReply={onReply}
                    />
                  )}
                  {m.id === newestMessageId && waiting.length > 0 && (
                    <UnansweredMarker
                      count={waiting.length}
                      since={waiting[0].dateSent}
                    />
                  )}
                  {m.id === briefAfterId && brief}
                  {!brief && m.id === newestMessageId && teach}
                </MessageScrollerItem>
              ))}
            </>
          )}
        </MessageScrollerContent>
      </MessageScrollerViewport>
      <MessageScrollerButton />
    </MessageScroller>
  );
};
