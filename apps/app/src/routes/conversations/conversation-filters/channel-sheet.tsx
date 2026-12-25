import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Drawer } from "vaul";

import { AllLabel } from "./all-label";
import { FilterItem } from "./filter-item";
import { SourceLabel } from "./source-label";
import type { SourceOption } from "./use-filter-options";

type ChannelSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channels: SourceOption[];
  agents: SourceOption[];
  isPicked: (option: SourceOption) => boolean;
  onPick: (option: SourceOption) => void;
  /** Tất cả kênh / Tất cả agent: drop that kind's pick. */
  onClear: (kind: SourceOption["source"]["kind"]) => void;
};

const Group: FC<{
  title: string;
  allLabel: string;
  allPicked: boolean;
  options: SourceOption[];
  isPicked: ChannelSheetProps["isPicked"];
  onPick: ChannelSheetProps["onPick"];
  onClear: () => void;
}> = ({ title, allLabel, allPicked, options, isPicked, onPick, onClear }) => (
  <div role="group" aria-label={title} className="flex flex-col gap-y-1">
    <Text
      size="xsmall"
      weight="plus"
      leading="compact"
      className="text-ui-fg-muted px-2 pt-2"
    >
      {title}
    </Text>
    <FilterItem active={allPicked} onClick={onClear}>
      <AllLabel label={allLabel} large />
    </FilterItem>
    {options.map((option) => (
      <FilterItem
        key={option.source.id}
        active={isPicked(option)}
        onClick={() => onPick(option)}
        count={option.count}
      >
        <SourceLabel option={option} withPlatform />
      </FilterItem>
    ))}
  </div>
);

/** Phones: Chọn kênh, the second column's Kênh and Agent in a bottom sheet. */
export const ChannelSheet: FC<ChannelSheetProps> = ({
  open,
  onOpenChange,
  channels,
  agents,
  isPicked,
  onPick,
  onClear,
}) => {
  const { t } = useTranslation();
  const picked = [...channels, ...agents].find(isPicked);

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="bg-ui-bg-overlay fixed inset-0 z-50" />
        <Drawer.Content
          aria-describedby={undefined}
          className="bg-ui-bg-subtle fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-xl outline-none"
        >
          <Drawer.Handle className="bg-ui-border-strong! mt-2 shrink-0" />
          <div className="flex items-baseline justify-between px-4 pb-1 pt-3">
            <Drawer.Title className="txt-large-plus text-ui-fg-base">
              {t("conversations.list.channelSheet.title")}
            </Drawer.Title>
            <Text size="xsmall" className="text-ui-fg-muted">
              {t("conversations.list.filter.waiting")}
            </Text>
          </div>
          {/* Padded scroller, so the picked row's shadow is not clipped. */}
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
            {channels.length > 0 && (
              <Group
                title={t("channels.title")}
                allLabel={t("conversations.list.column.allChannels")}
                allPicked={picked?.source.kind !== "account"}
                options={channels}
                isPicked={isPicked}
                onPick={onPick}
                onClear={() => onClear("account")}
              />
            )}
            {agents.length > 0 && (
              <Group
                title={t("agents.title")}
                allLabel={t("conversations.list.column.allAgents")}
                allPicked={picked?.source.kind !== "chatbot"}
                options={agents}
                isPicked={isPicked}
                onPick={onPick}
                onClear={() => onClear("chatbot")}
              />
            )}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
};
