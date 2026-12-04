import type { JSONContent } from "@tiptap/react";

/** Plain text as editor lines: one paragraph per line, braces left as typed. */
export const toPlainDoc = (text: string): JSONContent => ({
  type: "doc",
  content: text.split("\n").map((line) => ({
    type: "paragraph",
    content: line ? [{ type: "text", text: line }] : [],
  })),
});

/** Editor lines back to plain text. */
export const toPlainText = (doc: JSONContent): string =>
  (doc.content ?? [])
    .map((paragraph) =>
      (paragraph.content ?? [])
        .map((node) => (node.type === "hardBreak" ? "\n" : (node.text ?? "")))
        .join(""),
    )
    .join("\n");
