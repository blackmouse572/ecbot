import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@medusajs/ui";
import type { ConversationGetResponseDto } from "@repo/client";
import {
  PromptInput,
  PromptInputBody,
  PromptInputEmojiButton,
  PromptInputFooter,
  PromptInputProvider,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@repo/ui/common-components";
import type { FileUIPart } from "ai";
import { AIChatInputAttachments } from "@/components/ai-chat/ai-chat-input-attachments";
import { ChatAttachButtons } from "@/components/ai-chat/chat-attach-buttons";
import { CHAT_ATTACH_MAX_IMAGES } from "@/components/ai-chat/constants";
import { CountdownRing } from "./countdown-ring";
import { KakaoReplyBadge } from "./kakao-reply-badge";
import {
  KAKAO_REPLY_WINDOW_MS,
  type KakaoReplyWindow,
} from "./kakao-reply-window";
import { POLICY_URL } from "./reaction-window";
import { useTimeLeft } from "./use-time-left";

/** The ring and badge turn orange for the last minute. */
const LAST_MINUTE_MS = 60_000;
import { ReplyBar, type ReplyTarget } from "./reply-bar";

interface Props {
  isSending: boolean;
  /** Rejects when the files could not be stored, so the box keeps them. */
  onSubmit: (text: string, files: FileUIPart[]) => void | Promise<void>;
  /** Meta's 24h messaging window has closed: Messenger/Instagram reject any reply. */
  windowClosed?: boolean;
  /** KakaoTalk only: one reply per customer message, within 5 minutes. */
  kakao?: KakaoReplyWindow;
  /** What the customer's channel takes from the inbox; text only when absent. */
  uploads?: ConversationGetResponseDto["uploads"];
  /** The message the next reply quotes, picked by swipe or Reply. */
  replyTo?: ReplyTarget;
  onCancelReply?: () => void;
}

export const MessageComposer = ({
  isSending,
  onSubmit,
  windowClosed = false,
  kakao,
  uploads,
  replyTo,
  onCancelReply,
}: Props) => {
  const { t } = useTranslation();
  const kakaoLeft = useTimeLeft(
    kakao?.state === "open" ? kakao.deadline : undefined,
  );
  // At zero the parent's clock flips the window to expired.
  const kakaoClosed = !!kakao && kakao.state !== "open";
  const locked = windowClosed || kakaoClosed;
  const imageAccept = uploads?.image?.types.join(",");
  const fileAccept = uploads?.file?.types.join(",");
  const canAttach = !!(imageAccept || fileAccept);
  // Uploads run before the reply is queued: a second Enter meanwhile would
  // upload and send the same files again.
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Picking a message to answer puts the cursor in the box.
  const replyId = replyTo?.message.id;
  useEffect(() => {
    if (replyId) textareaRef.current?.focus();
  }, [replyId]);

  const submit = (
    <PromptInputSubmit
      className="ml-auto bg-ui-bg-interactive text-ui-fg-on-color hover:bg-ui-bg-interactive/80"
      status={isSending || uploading ? "submitted" : "idle"}
      disabled={locked || uploading}
      aria-label={t("actions.send")}
    />
  );

  return (
    <div className="relative">
      <div inert={locked} aria-hidden={locked || undefined}>
        {/* The provider holds the draft, so a refused upload keeps the text too. */}
        <PromptInputProvider>
          <PromptInput
            onSubmit={async ({ text, files }) => {
              // Rejecting, not returning, keeps the box as it is.
              if (uploadingRef.current) throw new Error("uploading");
              if (locked || (!text.trim() && !files.length)) return;
              uploadingRef.current = true;
              setUploading(true);
              try {
                await onSubmit(
                  text.trim(),
                  files.flatMap((f) => (f.url ? [{ ...f, url: f.url }] : [])),
                );
              } finally {
                uploadingRef.current = false;
                setUploading(false);
              }
            }}
            className="[&>div]:rounded-none"
            accept={
              canAttach
                ? [imageAccept, fileAccept].filter(Boolean).join(",")
                : undefined
            }
            multiple={canAttach}
            maxFiles={canAttach ? CHAT_ATTACH_MAX_IMAGES + 1 : 0}
            maxFileSize={
              canAttach
                ? Math.max(
                    uploads?.image?.maxBytes ?? 0,
                    uploads?.file?.maxBytes ?? 0,
                  )
                : undefined
            }
            // A channel that takes text only drops pasted files without a word.
            onError={(error) =>
              canAttach &&
              toast.error(
                error.code === "max_files"
                  ? t("chatbot.chat.attachLimit", {
                      count: CHAT_ATTACH_MAX_IMAGES,
                    })
                  : t("conversations.composer.attachNotSupported"),
              )
            }
          >
            {replyTo && onCancelReply && (
              <ReplyBar target={replyTo} onCancel={onCancelReply} />
            )}
            {canAttach && <AIChatInputAttachments />}
            <PromptInputBody>
              <PromptInputTextarea
                ref={textareaRef}
                placeholder={t(
                  kakao
                    ? "conversations.composer.kakaoPlaceholder"
                    : "conversations.composer.placeholder",
                )}
                maxLength={4097}
                disabled={locked}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && replyTo) onCancelReply?.();
                }}
              />
            </PromptInputBody>
            <PromptInputFooter>
              <div className="flex items-center gap-1">
                {canAttach && (
                  <ChatAttachButtons
                    imageAccept={imageAccept}
                    fileAccept={fileAccept}
                    maxBytes={{
                      image: uploads?.image?.maxBytes,
                      file: uploads?.file?.maxBytes,
                    }}
                  />
                )}
                <PromptInputEmojiButton
                  tooltip={t("general.emojiTooltip")}
                  searchPlaceholder={t("general.emojiSearch")}
                  noResultsLabel={t("general.emojiNoResults")}
                  loadingLabel={t("general.emojiLoading")}
                />
                {kakao?.state === "open" && (
                  <KakaoReplyBadge
                    left={kakaoLeft}
                    warnBelow={LAST_MINUTE_MS}
                  />
                )}
              </div>
              {kakao?.state === "open" ? (
                <span className="ml-auto">
                  <CountdownRing
                    left={kakaoLeft}
                    total={KAKAO_REPLY_WINDOW_MS}
                    warnBelow={LAST_MINUTE_MS}
                  >
                    {submit}
                  </CountdownRing>
                </span>
              ) : (
                submit
              )}
            </PromptInputFooter>
          </PromptInput>
        </PromptInputProvider>
      </div>
      {locked && (
        <div className="bg-ui-bg-base/80 absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center backdrop-blur-[2px]">
          <p className="txt-compact-small-plus text-ui-fg-base">
            {t(
              windowClosed
                ? "conversations.composer.windowClosed"
                : "conversations.composer.kakaoWindowClosed",
            )}
          </p>
          <p className="txt-compact-small text-ui-fg-subtle">
            {t("conversations.composer.windowClosedHint")}
            {windowClosed && (
              <>
                {" "}
                <a
                  href={POLICY_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="text-ui-fg-interactive underline"
                >
                  {t("conversations.reactions.policyLink")}
                </a>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
};
