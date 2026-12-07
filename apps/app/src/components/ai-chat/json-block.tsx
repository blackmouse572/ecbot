import { valueCode } from "@/utils/value-code";
import { CodeView } from "@repo/ui/components";
import type { FC } from "react";

type Props = {
  value: unknown;
  /** Show the text in the error colour. */
  error?: boolean;
};

/** A tool call's args, result or error, formatted as code. */
export const JsonBlock: FC<Props> = ({ value, error }) => {
  const { code, lang } = valueCode(value);

  return (
    <CodeView
      code={code}
      lang={error ? "plaintext" : lang}
      className={error ? "text-ui-fg-error" : undefined}
    />
  );
};
