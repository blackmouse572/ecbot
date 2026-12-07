import { Text } from "@medusajs/ui";
import { ScrollArea } from "@repo/ui/components";
import type { FC } from "react";
import { toolRunValueText } from "./tool-run-text";

type Props = {
  label: string;
  value: unknown;
  tone?: "base" | "error";
};

/** A labelled block of what went in or came out, wrapped to the drawer. */
export const ToolRunValue: FC<Props> = ({ label, value, tone = "base" }) => (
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
        <pre className="code-paragraph text-ui-fg-base px-3 py-2 font-mono break-words whitespace-pre-wrap">
          {toolRunValueText(value)}
        </pre>
      </ScrollArea>
    </div>
  </div>
);
