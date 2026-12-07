import { clx } from "@medusajs/ui";
import { type ComponentProps, type FC, useMemo } from "react";
import { type CodeLanguage, codeHighlighter } from "./code-highlighter";
import { codeTokenClass } from "./code-token-class";

export type { CodeLanguage } from "./code-highlighter";

type CodeViewProps = Omit<ComponentProps<"pre">, "children"> & {
  code: string;
  lang: CodeLanguage;
};

/**
 * Read-only code (embed snippets, JSON, requests), coloured by TanStack
 * Highlight. Wrap it in a ScrollArea to cap its height.
 */
export const CodeView: FC<CodeViewProps> = ({
  code,
  lang,
  className,
  ...props
}) => {
  const tokens = useMemo(
    () => codeHighlighter.tokenize(code, { lang }).tokens,
    [code, lang],
  );

  return (
    <pre
      data-language={lang}
      className={clx(
        "bg-ui-bg-subtle text-ui-fg-base txt-compact-small rounded-md border px-3 py-2 font-mono break-words whitespace-pre-wrap",
        className,
      )}
      {...props}
    >
      <code>
        {tokens.map((token, i) =>
          token.className ? (
            <span key={i} className={codeTokenClass[token.className]}>
              {token.value}
            </span>
          ) : (
            token.value
          ),
        )}
      </code>
    </pre>
  );
};
