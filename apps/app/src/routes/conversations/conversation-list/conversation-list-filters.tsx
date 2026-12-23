import { Input } from "@medusajs/ui";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CUSTOMER_STAGES } from "@/components/customer-marketing";
import { useCustomerTagList } from "@/hooks/api/customer-tags";
import { useFeatureFlags } from "@/hooks/api/feature-flags";
import { useAbility } from "@repo/auth";
import {
  DataTableFilter,
  type Filter,
} from "@/components/table/data-table/data-table-filter/data-table-filter";

export const CONVERSATION_FILTER_PREFIX = "conv";

/** The list's filters (the "conv_" params) from a URL's search, to carry them
 * from the list into a chat and back, so the column's pick stays put. */
export const listSearch = (search: string) => {
  const params = new URLSearchParams(search);
  for (const key of [...params.keys()]) {
    if (!key.startsWith(`${CONVERSATION_FILTER_PREFIX}_`)) params.delete(key);
  }
  const kept = params.toString();
  return kept ? `?${kept}` : "";
};

interface Props {
  search: string;
  onSearchChange: (value: string) => void;
}

/** Search and the filter menu. Channel, agent and Lọc nhanh are picked in the
 * second column (or the phone chips), so the menu keeps only Trạng thái and
 * the customer labels. */
export const ConversationListFilters = ({ search, onSearchChange }: Props) => {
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
    [t, tags, canReadCustomers, flags.marketing],
  );

  return (
    // Search and the filter button share one row; picked filters wrap below.
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-[160px] flex-1">
        <Input
          type="search"
          size="small"
          placeholder={t("conversations.list.search.placeholder")}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>
      <DataTableFilter
        filters={filters}
        prefix={CONVERSATION_FILTER_PREFIX}
        iconTrigger
        className="max-w-full"
      />
    </div>
  );
};
