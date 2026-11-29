import { ArrowUturnLeft, XMark } from "@medusajs/icons";
import { IconButton } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { MessageGetResponseDto } from "@/hooks/api/conversations";
import type { MessageAttachment } from "@/types/chat-message";

export interface ReplyTarget {
  message: MessageGetResponseDto;
  /** Who wrote it, as the inbox names them. */
  name: string;
}

interface Props {
  target: ReplyTarget;
  onCancel: () => void;
}

/** Above the reply box: whose message the reply answers and what it said,
 *  in one line. Tapping it scrolls back to the message. */
export const ReplyBar: FC<Props> = ({ target, onCancel }) => {
  const { t } = useTranslation();
  const { message, name } = target;
  const attachments = (message as { attachments?: MessageAttachment[] })
    .attachments;
  const first = attachments?.[0];
  const snippet =
    message.text ||
    (first?.type === "image"
      ? t("conversations.image")
      : (first?.name ?? t("conversations.attachment.file")));

  return (
    <div className="flex w-full items-start gap-2.5 pt-2.5 pr-1.5 pb-1 pl-3">
      <span className="bg-ui-fg-interactive w-0.5 self-stretch rounded-full" />
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={() =>
          document
            .getElementById(`msg-${message.id}`)
            ?.scrollIntoView({ block: "center", behavior: "smooth" })
        }
      >
        <span className="txt-compact-xsmall-plus text-ui-fg-base flex items-center gap-1">
          <ArrowUturnLeft className="text-ui-fg-muted size-3" />
          {t("conversations.reply.replyingTo", { name })}
        </span>
        <span className="txt-compact-xsmall text-ui-fg-subtle block truncate">
          {snippet}
        </span>
      </button>
      <IconButton
        size="small"
        variant="transparent"
        onClick={onCancel}
        aria-label={t("conversations.reply.cancel")}
      >
        <XMark />
      </IconButton>
    </div>
  );
};
