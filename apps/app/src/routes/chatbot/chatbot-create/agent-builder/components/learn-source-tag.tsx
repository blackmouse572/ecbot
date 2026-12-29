import type { LearnSource } from "@repo/agent-blueprint";
import { Popover, Text, clx } from "@medusajs/ui";
import { IconMessageCircle, IconWorld } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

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
            "bg-ui-bg-subtle text-ui-fg-subtle shadow-borders-base txt-compact-xsmall-plus",
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5",
            "hover:bg-ui-bg-subtle-hover hover:text-ui-fg-base transition-colors duration-150 ease-out",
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
          className="border-ui-border-strong border-l-2 pl-2.5 italic"
        >
          “{source.quote}”
        </Text>
      </Popover.Content>
    </Popover>
  );
};
