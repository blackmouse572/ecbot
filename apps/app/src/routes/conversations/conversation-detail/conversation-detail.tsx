import { clx, toast } from "@medusajs/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { listSearch } from "../conversation-list/conversation-list-filters";
import {
  useConversation,
  useConversationMessages,
  useMarkConversationRead,
  useReactToMessage,
  useSendOperatorReply,
  useUploadReplyAttachments,
} from "@/hooks/api/conversations";
import { readApiError } from "@/libs/api-error";
import type { ChatAttachmentResponseDto } from "@repo/client";
import type { FileUIPart } from "ai";
import { useMe } from "@/hooks/api/users";
import { useNowAt } from "@/hooks/use-now-at";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useSoundOnChange, useUISound } from "@/modules/sound";
import { ROUTES } from "@/routes";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@repo/ui/components";
import { CustomerSidePanel } from "../customer-side-panel";
import type { FollowupHighlight } from "../types";
import { ConversationDetailSkeleton } from "./conversation-detail-skeleton";
import { senderLabel } from "../sender-label";
import { handoffReasonLabel } from "../handoff-reason-label";
import { resolveState } from "../components/status-pill";
import { ConversationHeader } from "./conversation-header";
import { MessageComposer } from "./message-composer";
import { MessageList } from "./message-list";
import { PinnedOrder } from "./pinned-order";
import type { ReplyTarget } from "./reply-bar";
import {
  REACTION_WINDOW_MS,
  isMetaPlatform,
  isReactionWindowClosed,
  lastInboundAt,
} from "./reaction-window";
import {
  KAKAO_REPLY_WINDOW_MS,
  isKakaoPlatform,
  kakaoReplyWindow,
} from "./kakao-reply-window";
import { CustomerSheet } from "./customer-sheet";
import { useBotToolSync } from "./use-bot-tool-sync";
import { useConversationSidebar } from "./use-conversation-sidebar";

export function ConversationDetail() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { search } = useLocation();
  const { workspaceSlug } = useWorkspaceParams();

  const {
    open: sidebarOpen,
    toggle: toggleSidebar,
    isMobile,
  } = useConversationSidebar();

  const { user } = useMe();
  const currentOperatorId = (user as A)?.id as string | undefined;

  const { conversation, isLoading: isLoadingConversation } =
    useConversation(id);

  const {
    messages,
    isLoading: isLoadingMessages,
    isError: isMessagesError,
    isSuccess: hasMessagesPage,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useConversationMessages(id);

  const send = useSendOperatorReply(id);
  // The message the next reply quotes; another conversation starts clean.
  const [replyToId, setReplyToId] = useState<string>();
  useEffect(() => setReplyToId(undefined), [id]);
  const uploadAttachments = useUploadReplyAttachments(id);
  const markRead = useMarkConversationRead(id);
  const react = useReactToMessage(id, currentOperatorId);
  const playSound = useUISound();

  // Meta's 24h window closes while the page may be open: re-render right then.
  const accountType = (conversation as A)?.account?.type as string | undefined;
  const lastInbound = lastInboundAt(messages);

  const now = useNowAt(
    lastInbound === undefined
      ? undefined
      : isMetaPlatform(accountType)
        ? lastInbound + REACTION_WINDOW_MS + 1
        : isKakaoPlatform(accountType)
          ? lastInbound + KAKAO_REPLY_WINDOW_MS + 1
          : undefined,
  );

  // A new newest message from the customer. Keyed on the newest id, so
  // loading older pages or our own sends stay quiet; so does dropping a
  // failed optimistic send (`tmp-` id), which can uncover an older message.
  const newestMessage = messages.at(-1);
  useSoundOnChange(
    isLoadingMessages ? undefined : (newestMessage?.id ?? null),
    (previous) =>
      !previous?.startsWith("tmp-") && newestMessage?.direction === "INBOUND"
        ? "receive"
        : null,
    id,
  );

  // What the bot just did with a tool shows in the side panel right away.
  useBotToolSync(
    id,
    (conversation as A)?.customerId as string | undefined,
    messages,
    hasMessagesPage,
  );

  // Scrolls the message thread to the message that triggered a followup and
  // briefly highlights it. Kept minimal: no context/state lib, just a DOM
  // lookup by the stable `msg-${id}` id each MessageBubble carries.
  const scrollToMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);

    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("bg-ui-tag-orange-bg", "rounded-md");
    window.setTimeout(() => {
      el.classList.remove("bg-ui-tag-orange-bg", "rounded-md");
    }, 1500);
  }, []);

  // Only a loaded message can be scrolled to.
  const hasMessage = useCallback(
    (messageId: string) => messages.some((m) => m.id === messageId),
    [messages],
  );

  // A message's bell: open the customer panel and ring that reminder.
  const [followupHighlight, setFollowupHighlight] =
    useState<FollowupHighlight>();
  useEffect(() => setFollowupHighlight(undefined), [id]);
  const showFollowup = (followupId: string) => {
    setFollowupHighlight({ followupId, at: Date.now() });
    if (!sidebarOpen) toggleSidebar();
  };

  // Small screens: "view message" in the details screen closes it first, so
  // the scroll waits until the thread is mounted again.
  const pendingScrollRef = useRef<string | null>(null);
  useEffect(() => {
    if (sidebarOpen || !pendingScrollRef.current) return;
    const messageId = pendingScrollRef.current;
    pendingScrollRef.current = null;
    requestAnimationFrame(() => scrollToMessage(messageId));
  }, [sidebarOpen, scrollToMessage]);

  // Mark the conversation as "viewed" so the handoff dot disappears on the list,
  // and record the operator's read state for the unread badge.
  useEffect(() => {
    if (!id) return;
    const key = `conversations.lastViewedAt.${id}`;
    const now = Date.now();

    try {
      const last = localStorage.getItem(key);

      // Debounce: skip if viewed within the last 5 seconds (rapid navigation guard)
      if (last && now - parseInt(last, 10) < 5000) return;
      localStorage.setItem(key, now.toString());
    } catch {
      /* ignore */
    }

    markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!id) return null;

  if (isLoadingConversation && !conversation) {
    return <ConversationDetailSkeleton />;
  }

  if (!conversation) {
    return (
      <div className="text-ui-fg-subtle flex flex-1 items-center justify-center">
        {t("conversations.detail.notFound")}
      </div>
    );
  }

  const replyMessage = replyToId
    ? messages.find((m) => m.id === replyToId)
    : undefined;
  const replyTarget: ReplyTarget | undefined = replyMessage && {
    message: replyMessage,
    name:
      replyMessage.direction === "INBOUND"
        ? senderLabel(conversation as A, t)
        : t("conversations.reply.you"),
  };

  const onSend = async (text: string, files: FileUIPart[] = []) => {
    // Uploaded first: a refused file keeps the message and its files in
    // the reply box, so the operator can change them and send again.
    let attachments: ChatAttachmentResponseDto[] | undefined;

    if (files.length) {
      try {
        attachments = await uploadAttachments(files);
      } catch (error) {
        toast.error(
          readApiError(error).message ?? t("chatbot.chat.attachFailed"),
        );
        throw error;
      }
    }

    const replyTo = replyTarget?.message;
    setReplyToId(undefined);
    send.mutate(
      { text, attachments, previews: files, replyTo },
      {
        onSuccess: () => playSound("send"),
        // The API says why when it knows (a closed KakaoTalk reply window).
        onError: (error) => {
          toast.error(
            readApiError(error).message ?? t("conversations.errors.sendFailed"),
          );
        },
      },
    );
  };

  const onRetry = (text: string, clientNonce: string) => {
    send.mutate(
      { text, retryOfClientNonce: clientNonce },
      {
        onSuccess: () => playSound("send"),
        // The API says why when it knows (a closed KakaoTalk reply window).
        onError: (error) => {
          toast.error(
            readApiError(error).message ?? t("conversations.errors.sendFailed"),
          );
        },
      },
    );
  };

  // useReactToMessage already rolls back + toasts on error, so no extra
  // onError handling is needed here.
  const onReact = (
    messageId: string,
    emoji: string,
    action: "react" | "unreact",
  ) => {
    react.mutate({ messageId, emoji, action });
  };

  const customerId = (conversation as A).customerId as string | undefined;

  // Meta (Messenger/IG) only allows operator reactions within the 24h window
  // opened by the customer's last inbound message; outside it the picker is
  // disabled with an explanatory tooltip (#248). Replies follow the same rule,
  // so the composer is disabled under an overlay too.
  const reactionWindowClosed = isReactionWindowClosed(
    accountType,
    messages,
    now,
  );

  // The composer locks only when the loaded messages can be trusted: not while
  // loading or after a failed load, and not when the customer's last message
  // may sit on an older, unloaded page. Meta still enforces the rule.
  const messagesTrusted =
    !isLoadingMessages &&
    !isMessagesError &&
    (lastInbound !== undefined || !hasNextPage);
  const replyWindowClosed = reactionWindowClosed && messagesTrusted;

  // KakaoTalk: one reply per customer message, within 5 minutes.
  const kakao =
    isKakaoPlatform(accountType) && messagesTrusted
      ? kakaoReplyWindow(messages, now)
      : undefined;

  const threadInner = (
    <>
      <ConversationHeader
        conversation={conversation}
        onBack={
          isMobile
            ? () =>
                navigate(
                  `/${workspaceSlug}/${ROUTES.Conversations}${listSearch(search)}`,
                )
            : undefined
        }
        onOpenCustomer={isMobile ? toggleSidebar : undefined}
      />
      <MessageList
        conversationId={id}
        messages={messages}
        isLoading={isLoadingMessages && messages.length === 0}
        hasNextPage={!!hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        fetchNextPage={fetchNextPage}
        onRetry={onRetry}
        currentOperatorId={currentOperatorId}
        senderName={senderLabel(conversation as A, t)}
        canReact={conversation.canReact}
        canUnreact={conversation.canUnreact}
        reactionWindowClosed={reactionWindowClosed}
        onReact={onReact}
        onReply={
          conversation.canReplyTo ? (m) => setReplyToId(m.id) : undefined
        }
        onShowFollowup={showFollowup}
        handoff={
          conversation.handoffAt && resolveState(conversation) === "needsYou"
            ? {
                at: conversation.handoffAt,
                reasonLabel: handoffReasonLabel(conversation.handoffReason, t),
                brief: conversation.handoffBrief,
              }
            : undefined
        }
      />
      {isMobile && customerId && <PinnedOrder customerId={customerId} />}
      <MessageComposer
        isSending={send.isPending}
        onSubmit={onSend}
        windowClosed={replyWindowClosed}
        kakao={kakao}
        uploads={conversation.uploads}
        replyTo={replyTarget}
        onCancelReply={() => setReplyToId(undefined)}
      />
      {/* Child routes: Dạy bot's Bổ sung kiến thức form, as a modal. */}
      <Outlet />
    </>
  );

  // The conversation went with the erased customer: back to the list.
  const leaveErasedConversation = () =>
    navigate(`/${workspaceSlug}/${ROUTES.Conversations}`);

  const sidebar = (
    <CustomerSidePanel
      // A new customer opens a fresh panel: values appear, they don't animate.
      key={customerId ?? "none"}
      customerId={customerId}
      conversationId={id}
      isOpen={sidebarOpen}
      onToggle={toggleSidebar}
      onViewMessage={scrollToMessage}
      hasMessage={hasMessage}
      focusFollowup={followupHighlight}
      onCustomerErased={leaveErasedConversation}
    />
  );

  if (isMobile) {
    // Phones: the customer panel is a bottom sheet over the chat (04c).
    return (
      <div className="flex flex-1 flex-col overflow-hidden">
        {threadInner}
        <CustomerSheet
          open={sidebarOpen}
          onOpenChange={(open) => open !== sidebarOpen && toggleSidebar()}
        >
          <CustomerSidePanel
            key={customerId ?? "none"}
            customerId={customerId}
            conversationId={id}
            inSheet
            focusFollowup={followupHighlight}
            onCustomerErased={leaveErasedConversation}
            hasMessage={hasMessage}
            onViewMessage={(messageId) => {
              pendingScrollRef.current = messageId;
              toggleSidebar();
            }}
          />
        </CustomerSheet>
      </div>
    );
  }

  // Desktop: the chat and the customer column are two white sheets on the
  // grey ground (Doop 03d), split by a gap rather than a line.
  const sheet =
    "bg-ui-bg-base shadow-elevation-card-rest flex h-full min-w-0 flex-col overflow-hidden rounded-lg";

  return (
    <div className="flex flex-1 overflow-hidden">
      {sidebarOpen ? (
        // Open: thread and customer panel share a resizable split (persisted).
        <ResizablePanelGroup
          direction="horizontal"
          autoSaveId="conversations:detail"
          // The handle is z-indexed; isolate it so drawers and their scrim cover it.
          className="isolate"
        >
          <ResizablePanel id="thread" order={1} defaultSize={72} minSize={45}>
            <div className={sheet}>{threadInner}</div>
          </ResizablePanel>
          <ResizableHandle
            withHandle
            className="w-2 bg-transparent hover:bg-transparent data-[resize-handle-state=drag]:bg-transparent"
          />
          <ResizablePanel
            id="customer"
            order={2}
            defaultSize={28}
            minSize={20}
            maxSize={45}
          >
            <div className={sheet}>{sidebar}</div>
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        // Collapsed: thread fills the space beside the thin customer rail.
        <>
          <div className={clx(sheet, "flex-1")}>{threadInner}</div>
          {sidebar}
        </>
      )}
    </div>
  );
}
