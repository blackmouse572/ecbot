import { Input } from "@medusajs/ui";
import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CUSTOMER_STAGES } from "@/components/customer-marketing";
import { useCustomerTagList } from "@/hooks/api/customer-tags";
import { useFeatureFlags } from "@/hooks/api/feature-flags";
import { useAbility } from "@repo/auth";
import {
  DataTableFilter,
  type Filter,
} from "@/components/table/data-table/data-table-filter/data-table-filter";

export type GroupBy = "none" | "account" | "chatbot";

export const CONVERSATION_FILTER_PREFIX = "conv";

/** Chờ bạn, a quick filter outside the filter menu. */
export const CONVERSATION_WAITING_PARAM = "waiting";

interface Option {
  id: string;
  name?: string;
}

interface Props {
  search: string;
  onSearchChange: (value: string) => void;
  chatbots: Option[];
  accounts: Option[];
  /** Quick filters next to the filter button, e.g. Chờ bạn. */
  quickFilters?: ReactNode;
}

export const ConversationListFilters = ({
  search,
  onSearchChange,
  chatbots,
  accounts,
  quickFilters,
}: Props) => {
  const { t } = useTranslation();
  const { flags } = useFeatureFlags();
  // Tags and stages are customer labels: the API asks for read CUSTOMER.
  const canReadCustomers = useAbility().can("read", "CUSTOMER");
  const { tags } = useCustomerTagList({ enabled: canReadCustomers });

  const filters = useMemo<Filter[]>(
    () => [
      {
        key: "status",
        label: t("conversations.list.filter.status"),
        type: "select",
        options: [
          { label: t("conversations.status.lifecycle.OPEN"), value: "OPEN" },
          {
            label: t("conversations.status.lifecycle.RESOLVED"),
            value: "RESOLVED",
          },
        ],
      },
      {
        key: "chatbot",
        label: t("conversations.list.filter.chatbot"),
        type: "select",
        searchable: true,
        options: chatbots.map((c) => ({ label: c.name ?? c.id, value: c.id })),
      },
      {
        key: "account",
        label: t("conversations.list.filter.account"),
        type: "select",
        searchable: true,
        options: accounts.map((a) => ({ label: a.name ?? a.id, value: a.id })),
      },
      ...(canReadCustomers
        ? [
            {
              key: "tag",
              label: t("conversations.list.filter.tag"),
              type: "select" as const,
              multiple: true,
              searchable: true,
              options: tags.map((tag) => ({
                label: tag.emoji ? `${tag.emoji} ${tag.name}` : tag.name,
                value: tag.id,
              })),
            },
          ]
        : []),
      ...(canReadCustomers && flags.marketing
        ? [
            {
              key: "stage",
              label: t("conversations.list.filter.stage"),
              type: "select" as const,
              multiple: true,
              options: CUSTOMER_STAGES.map((value) => ({
                label: t(`customerMarketing.stage.${value}`),
                value,
              })),
            },
          ]
        : []),
    ],
    [t, chatbots, accounts, tags, canReadCustomers, flags.marketing],
  );

  return (
    // Search and the filter button share one row; picked filters wrap below.
    <div className="border-ui-border-base flex flex-wrap items-center gap-2 border-b px-4 pb-3 pt-2">
      <div className="min-w-[160px] flex-1">
        <Input
          type="search"
          size="small"
          placeholder={t("conversations.list.search.placeholder")}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      {quickFilters}
      <DataTableFilter
        filters={filters}
        prefix={CONVERSATION_FILTER_PREFIX}
        iconTrigger
        className="max-w-full"
      />
    </div>
  );
};
