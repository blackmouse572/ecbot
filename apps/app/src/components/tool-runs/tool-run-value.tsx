import { Text } from "@medusajs/ui";
import { CodeView, ScrollArea } from "@repo/ui/components";
import type { FC } from "react";
import { toolRunValueCode } from "./tool-run-text";

type Props = {
  label: string;
  value: unknown;
  tone?: "base" | "error";
};

/** A labelled block of what went in or came out, wrapped to the drawer. */
export const ToolRunValue: FC<Props> = ({ label, value, tone = "base" }) => {
  const { code, lang } = toolRunValueCode(value);

  return (
    <div className="flex flex-col gap-y-1.5">
      <Text
        size="xsmall"
        weight="plus"
        className={tone === "error" ? "text-ui-fg-error" : "text-ui-fg-subtle"}
      >
        {label}
      </Text>
      <div className="bg-ui-bg-subtle border-ui-border-base rounded-lg border">
        <ScrollArea className="h-auto" viewportClassName="max-h-72">
          <CodeView
            code={code}
            lang={tone === "error" ? "plaintext" : lang}
            className="rounded-none border-0 bg-transparent"
          />
        </ScrollArea>
      </div>
    </div>
  );
};
