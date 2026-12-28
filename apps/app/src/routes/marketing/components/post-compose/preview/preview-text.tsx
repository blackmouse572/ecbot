import { clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { POST_LINK } from "../post-editor-highlight";

type PreviewTextProps = {
  text: string;
  /** Cut after this many characters or lines, like the feed does. */
  maxChars?: number;
  maxLines?: number;
  /** "Xem thêm" or "thêm", shown after the cut. */
  more?: string;
  /** In front of the text, such as Instagram's bold username. */
  lead?: ReactNode;
  /** AI is rewriting it: grey lines stand in for the text. */
  writing?: boolean;
  empty: string;
  className?: string;
};

const cut = (text: string, maxChars: number, maxLines: number) => {
  let end = Math.min(text.length, maxChars);
  let lines = 0;
  for (let index = 0; index < end; index++) {
    if (text[index] === "\n" && ++lines >= maxLines) {
      end = index;
      break;
    }
  }
  return end < text.length ? text.slice(0, end).trimEnd() : null;
};

/** Hashtags and links in the feed's link colour. */
const withLinks = (text: string) => {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(POST_LINK)) {
    const at = match.index ?? 0;
    parts.push(text.slice(last, at));
    parts.push(
      <span key={at} className="text-ui-fg-interactive">
        {match[0]}
      </span>,
    );
    last = at + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
};

/** The post's words the way a feed shows them, cut where the feed cuts. */
export const PreviewText: FC<PreviewTextProps> = ({
  text,
  maxChars = Infinity,
  maxLines = Infinity,
  more,
  lead,
  writing,
  empty,
  className,
}) => {
  if (writing) {
    return (
      <div aria-hidden className={clx("flex flex-col gap-y-2 py-1", className)}>
        {["w-[86%]", "w-[94%]", "w-[72%]", "w-[40%]"].map((width) => (
          <div
            key={width}
            className={clx("bg-ui-bg-switch-off h-3 rounded-full", width)}
          />
        ))}
      </div>
    );
  }
  if (!text.trim()) {
    return (
      <p className={clx("text-ui-fg-muted", className)}>
        {lead}
        {empty}
      </p>
    );
  }
  const short = cut(text, maxChars, maxLines);
  return (
    <p
      className={clx(
        "animate-reveal whitespace-pre-wrap break-words",
        className,
      )}
    >
      {lead}
      {withLinks(short ?? text)}
      {short !== null && more && (
        <span className="text-ui-fg-muted font-medium">... {more}</span>
      )}
    </p>
  );
};
