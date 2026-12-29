import type { LearnSource } from "@repo/agent-blueprint";
import { Popover, Text, clx } from "@medusajs/ui";
import { IconMessageCircle, IconWorld } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

// Semantic tag colours: purple for the page profile, blue for messages.
const TONE: Record<LearnSource["source"], string> = {
  page: "bg-ui-tag-purple-bg border-ui-tag-purple-border text-ui-tag-purple-text",
  chat: "bg-ui-tag-blue-bg border-ui-tag-blue-border text-ui-tag-blue-text",
};

/** "Từ trang" / "Từ tin nhắn" under a learned answer; tap shows the shop's own line. */
export const LearnSourceTag: FC<{ source: LearnSource }> = ({ source }) => {
  const { t } = useTranslation();
  const Icon = source.source === "page" ? IconWorld : IconMessageCircle;
  return (
    <Popover>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={clx(
            "txt-compact-xsmall-plus inline-flex items-center gap-1 rounded-full border px-2 py-0.5",
            "transition-[filter,transform] duration-150 ease-out hover:brightness-95 active:scale-[0.97]",
            "motion-reduce:transition-[filter] motion-reduce:active:scale-100",
            TONE[source.source],
          )}
        >
          <Icon size={12} />
          {t(
            source.source === "page"
              ? "agentBuilder.learn.sourcePage"
              : "agentBuilder.learn.sourceChat",
          )}
        </button>
      </Popover.Trigger>
      <Popover.Content
        align="end"
        className="flex max-w-[320px] flex-col gap-1.5 p-3"
      >
        <Text size="xsmall" className="text-ui-fg-muted">
          {t(
            source.source === "page"
              ? "agentBuilder.learn.quoteFromPage"
              : "agentBuilder.learn.quoteFromChat",
          )}
        </Text>
        <Text
          size="small"
          className={clx(
            "border-l-2 pl-2.5 italic",
            source.source === "page"
              ? "border-ui-tag-purple-icon"
              : "border-ui-tag-blue-icon",
          )}
        >
          “{source.quote}”
        </Text>
      </Popover.Content>
    </Popover>
  );
};
