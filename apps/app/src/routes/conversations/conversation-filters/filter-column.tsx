import { BellAlert } from "@medusajs/icons";
import { Divider, Text, clx } from "@medusajs/ui";
import { IconInbox } from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { useFollowups } from "@/hooks/api/followups";
import { useWorkspace } from "@/hooks/api/workspace";
import { ROUTES } from "@/routes/constants";
import { QUICK_FILTER_ICONS } from "../constants";
import { AllLabel } from "./all-label";
import { FilterItem } from "./filter-item";
import { SourceLabel } from "./source-label";
import { useConversationFilterParams } from "./use-conversation-filter-params";
import { useFilterOptions, type SourceOption } from "./use-filter-options";

const Section: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => (
  <div role="group" aria-label={title} className="flex flex-col gap-y-0.5 py-2">
    <Text
      size="xsmall"
      weight="plus"
      leading="compact"
      className="text-ui-fg-muted px-2 pb-1"
    >
      {title}
    </Text>
    {children}
  </div>
);

/** Hội thoại's second column: open the list by job (Lọc nhanh), by channel or
 * by agent. Desktop only; phones get the same picks as chips and a sheet. */
export const FilterColumn = () => {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const { quick, channels, agents } = useFilterOptions();
  const params = useConversationFilterParams();
  const { count: followups } = useFollowups({
    status: "SCHEDULED",
    perPage: 1,
  });
  const isPicked = ({ source }: SourceOption) =>
    params.source?.kind === source.kind && params.source.id === source.id;

  const sourceItems = (
    kind: SourceOption["source"]["kind"],
    allLabel: string,
    options: SourceOption[],
  ) => [
    <FilterItem
      key="all"
      active={params.source?.kind !== kind}
      onClick={() => params.clearSource(kind)}
    >
      <AllLabel label={allLabel} />
    </FilterItem>,
    ...options.map((option) => (
      <FilterItem
        key={option.source.id}
        active={isPicked(option)}
        onClick={() => params.toggleSource(option.source)}
        count={option.count}
      >
        <SourceLabel option={option} />
      </FilterItem>
    )),
  ];

  return (
    // Padded scroller, so the picked item's shadow is not clipped.
    <nav
      aria-label={t("conversations.list.column.label")}
      className="flex h-full w-[200px] shrink-0 flex-col overflow-y-auto p-2"
    >
      <Section title={t("conversations.list.quick.title")}>
        <FilterItem active={!params.quick} onClick={params.clearQuick}>
          <span className="grid size-5 shrink-0 place-items-center rounded text-ui-fg-muted">
            <IconInbox size={14} stroke={1.75} />
          </span>
          <Text size="small" leading="compact" className="truncate">
            {t("conversations.list.quick.all")}
          </Text>
        </FilterItem>
        {quick.map((option) => {
          const { Icon, tone } = QUICK_FILTER_ICONS[option.id];
          return (
            <FilterItem
              key={option.id}
              active={params.quick === option.id}
              onClick={() => params.toggleQuick(option.id)}
              count={option.count}
            >
              <span
                className={clx(
                  "grid size-5 shrink-0 place-items-center rounded",
                  tone,
                )}
              >
                <Icon size={14} stroke={1.75} />
              </span>
              <Text size="small" leading="compact" className="truncate">
                {option.label}
              </Text>
            </FilterItem>
          );
        })}
      </Section>
      {channels.length > 0 && (
        <>
          <Divider variant="dashed" />
          <Section title={t("channels.title")}>
            {sourceItems(
              "account",
              t("conversations.list.column.allChannels"),
              channels,
            )}
          </Section>
        </>
      )}
      {agents.length > 0 && (
        <>
          <Divider variant="dashed" />
          <Section title={t("agents.title")}>
            {sourceItems(
              "chatbot",
              t("conversations.list.column.allAgents"),
              agents,
            )}
          </Section>
        </>
      )}
      <div className="flex-1" />
      <Divider variant="dashed" />
      <Link
        to={`/${workspace?.slug}/${ROUTES.Followups}`}
        className="text-ui-fg-subtle hover:bg-ui-bg-subtle-hover focus-visible:shadow-borders-focus mt-2 flex items-center gap-x-2 rounded-md px-2 py-1.5 outline-none"
      >
        <BellAlert />
        <Text size="small" leading="compact" className="flex-1">
          {t("followups.title")}
        </Text>
        {followups > 0 && (
          <Text
            size="xsmall"
            leading="compact"
            className="text-ui-fg-muted tabular-nums"
          >
            {followups}
          </Text>
        )}
      </Link>
    </nav>
  );
};
