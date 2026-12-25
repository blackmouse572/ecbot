import { ChevronDownMini } from "@medusajs/icons";
import { Button, clx } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";

import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { PlatformIconStack } from "@/components/platform-icon/platform-icon-stack";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-name-cell";
import { ChannelSheet } from "./channel-sheet";
import { useConversationFilterParams } from "./use-conversation-filter-params";
import { useFilterOptions, type SourceOption } from "./use-filter-options";

/** Phones and narrow windows: the second column as a Kênh button that opens
 * Chọn kênh, and Lọc nhanh as chips. */
export const PhoneFilters: FC<{ className?: string }> = ({ className }) => {
  const { t } = useTranslation();
  const { quick, channels, agents } = useFilterOptions();
  const params = useConversationFilterParams();
  const [sheetOpen, setSheetOpen] = useState(false);
  const isPicked = ({ source }: SourceOption) =>
    params.source?.kind === source.kind && params.source.id === source.id;
  const picked = [...channels, ...agents].find(isPicked);
  const types = [...new Set(channels.map((channel) => channel.type!))];

  return (
    <div className={clx("flex flex-wrap items-center gap-2", className)}>
      {channels.length + agents.length > 0 && (
        <Button
          type="button"
          size="small"
          variant="secondary"
          aria-haspopup="dialog"
          // The agent's face carries a letter; the name alone labels the pill.
          aria-label={picked?.label ?? t("channels.title")}
          onClick={() => setSheetOpen(true)}
          className="rounded-full pl-1"
        >
          {picked?.source.kind === "chatbot" ? (
            <ChatbotNameCell
              name={picked.label}
              size="small"
              className="max-w-[160px]"
            />
          ) : (
            <>
              {/* The logos repeat the label for screen readers. */}
              <span aria-hidden className="flex">
                {picked?.type ? (
                  <PlatformIcon type={picked.type} size={20} />
                ) : (
                  <PlatformIconStack types={types} />
                )}
              </span>
              <span className="max-w-[140px] truncate">
                {picked?.label ?? t("channels.title")}
              </span>
            </>
          )}
          <ChevronDownMini className="text-ui-fg-muted" />
        </Button>
      )}
      <Button
        type="button"
        size="small"
        variant={params.quick ? "secondary" : "primary"}
        aria-pressed={!params.quick}
        onClick={params.clearQuick}
        className="rounded-full"
      >
        {t("conversations.list.quick.all")}
      </Button>
      {quick.map((option) => {
        const active = params.quick === option.id;
        return (
          <Button
            key={option.id}
            type="button"
            size="small"
            variant={active ? "primary" : "secondary"}
            aria-pressed={active}
            onClick={() => params.toggleQuick(option.id)}
            className="rounded-full"
          >
            {option.label}
            {option.count > 0 && (
              <span className="tabular-nums opacity-70">{option.count}</span>
            )}
          </Button>
        );
      })}
      <ChannelSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        channels={channels}
        agents={agents}
        isPicked={isPicked}
        onPick={(option) => {
          params.toggleSource(option.source);
          setSheetOpen(false);
        }}
        onClear={(kind) => {
          params.clearSource(kind);
          setSheetOpen(false);
        }}
      />
    </div>
  );
};
