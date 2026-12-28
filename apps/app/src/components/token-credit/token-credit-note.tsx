import { clx } from "@medusajs/ui";
import type { FC } from "react";
import ReactMarkdown from "react-markdown";
import { NOTE_ELEMENTS } from "./constants";

type TokenCreditNoteProps = { note: string; className?: string };

/** A note from our team, written in Markdown: bold, italics, lists, links.
 * Anything else (headings, images, raw HTML) shows as its text. */
export const TokenCreditNote: FC<TokenCreditNoteProps> = ({
  note,
  className,
}) => (
  <div
    className={clx(
      "txt-small text-ui-fg-base flex flex-col gap-y-2 break-words",
      className,
    )}
  >
    <ReactMarkdown
      allowedElements={NOTE_ELEMENTS}
      unwrapDisallowed
      components={{
        strong: ({ children }) => (
          <strong className="font-medium">{children}</strong>
        ),
        ul: ({ children }) => <ul className="list-disc pl-5">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-5">{children}</ol>,
        a: ({ children, href }) => (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ui-fg-interactive hover:text-ui-fg-interactive-hover underline underline-offset-2"
          >
            {children}
          </a>
        ),
      }}
    >
      {note}
    </ReactMarkdown>
  </div>
);
