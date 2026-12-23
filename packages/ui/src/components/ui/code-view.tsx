import { clx } from "@medusajs/ui";
import {
  type ComponentProps,
  type FC,
  Fragment,
  type ReactNode,
  useMemo,
} from "react";
import { type CodeLanguage, codeHighlighter } from "./code-highlighter";
import { codeTokenClass } from "./code-token-class";

export type { CodeLanguage } from "./code-highlighter";

type CodeViewProps = Omit<ComponentProps<"pre">, "children"> & {
  code: string;
  lang: CodeLanguage;
  /** Text to stand out in the code: a secret, or a placeholder to replace. */
  mark?: string;
};

/** The token's text, with every `mark` in it highlighted. */
const withMark = (value: string, mark: string | undefined): ReactNode => {
  if (!mark || !value.includes(mark)) return value;
  return value.split(mark).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <mark className="bg-ui-tag-orange-bg text-ui-tag-orange-text rounded px-0.5 font-medium">
          {mark}
        </mark>
      )}
      {part}
    </Fragment>
  ));
};

/**
 * Read-only code (embed snippets, JSON, requests), coloured by TanStack
 * Highlight. Wrap it in a ScrollArea to cap its height.
 */
export const CodeView: FC<CodeViewProps> = ({
  code,
  lang,
  mark,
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
              {withMark(token.value, mark)}
            </span>
          ) : (
            withMark(token.value, mark)
          ),
        )}
      </code>
    </pre>
  );
};
