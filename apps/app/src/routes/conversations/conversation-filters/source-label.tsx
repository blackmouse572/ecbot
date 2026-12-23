import { Text, clx } from "@medusajs/ui";
import type { FC } from "react";

import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-name-cell";
import type { SourceOption } from "./use-filter-options";

type SourceLabelProps = {
  option: SourceOption;
  /** The sheet names the platform under each channel. */
  withPlatform?: boolean;
};

/** A channel (logo, name, a send problem) or an agent (face and name). */
export const SourceLabel: FC<SourceLabelProps> = ({
  option,
  withPlatform = false,
}) => {
  if (option.source.kind === "chatbot") {
    return (
      <ChatbotNameCell
        name={option.label}
        avatar={option.avatar ?? undefined}
        size="small"
      />
    );
  }

  const second = option.problem?.label ?? (withPlatform && option.platform);

  return (
    <>
      <PlatformIcon type={option.type} size={withPlatform ? 24 : 18} />
      <span className="flex min-w-0 flex-col">
        <Text size="small" leading="compact" className="truncate">
          {option.label}
        </Text>
        {second && (
          <Text
            size="xsmall"
            leading="compact"
            className={clx(
              "truncate",
              option.problem?.color === "red"
                ? "text-ui-fg-error"
                : option.problem
                  ? "text-ui-tag-orange-text"
                  : "text-ui-fg-muted",
            )}
          >
            {second}
          </Text>
        )}
      </span>
    </>
  );
};
