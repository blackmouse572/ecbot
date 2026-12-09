import { IconExternalLink, IconMessageCircle } from "@tabler/icons-react";
import { type FC, useState } from "react";
import { useTranslation } from "react-i18next";
import type { MessageReplyToResponseDto } from "@/hooks/api/conversations";

interface Props {
  replyTo: MessageReplyToResponseDto;
}

/** Comments shown before the rest of a long chain is folded away. */
const VISIBLE_COMMENTS = 2;

/** The public post a comment sits under (Threads), drawn like a quoted
 *  message: who wrote the post, its text in a faded bubble the comment
 *  tucks over, the comments between them (the latest two, older ones
 *  behind "+N"), and a link to the post on the platform. */
export const PostQuote: FC<Props> = ({ replyTo }) => {
  const { t } = useTranslation();
  const { author, text, url, comments = [] } = replyTo;
  const [expanded, setExpanded] = useState(false);
  const hidden = expanded ? 0 : Math.max(0, comments.length - VISIBLE_COMMENTS);

  return (
    <div className={text ? "-mb-6 flex flex-col gap-1" : "flex flex-col gap-1"}>
      <span className="txt-compact-xsmall text-ui-fg-muted flex items-center gap-1">
        <IconMessageCircle size={12} stroke={1.75} />
        {text && author
          ? t("conversations.quote.post", { author })
          : t("conversations.quote.unknownPost")}
      </span>
      {text && (
        <div className="bg-ui-bg-switch-off text-ui-fg-subtle txt-small flex max-w-[80%] flex-col gap-1 rounded-2xl px-3 pt-2 pb-7">
          <span className="line-clamp-3 whitespace-pre-line">{text}</span>
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="txt-compact-xsmall text-ui-fg-muted hover:text-ui-fg-subtle self-start"
            >
              {t("conversations.quote.moreComments", { count: hidden })}
            </button>
          )}
          {comments.slice(hidden).map((comment, i) => (
            <span
              key={hidden + i}
              className="border-ui-border-strong line-clamp-2 border-l-2 pl-2"
            >
              {comment.author && `@${comment.author}: `}
              {comment.text}
            </span>
          ))}
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="txt-compact-xsmall text-ui-fg-interactive hover:text-ui-fg-interactive-hover flex items-center gap-1 self-start"
            >
              {t("conversations.quote.openPost")}
              <IconExternalLink size={12} stroke={1.75} />
            </a>
          )}
        </div>
      )}
    </div>
  );
};
