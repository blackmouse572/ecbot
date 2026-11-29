import type { CustomerMergeSuggestionCustomerSummaryDto } from "@/hooks/api/customer-merge-suggestions";
import { formatRelativeTime } from "@/utils/formatters";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CustomerChip } from "../../components/customer-chip";

interface Props {
  customer: CustomerMergeSuggestionCustomerSummaryDto;
}

/** One of the two profiles, with what it would bring to the merge. */
export const ProfileCard: FC<Props> = ({ customer }) => {
  const { t, i18n } = useTranslation();
  const stats = [
    t("customers.list.conversationCount", {
      count: customer.conversationCount ?? 0,
    }),
    customer.orderCount
      ? t("customers.suggestions.meta.orderCount", {
          count: customer.orderCount,
        })
      : t("customers.suggestions.meta.noOrders"),
    customer.lastMessageAt
      ? t("customers.suggestions.meta.lastMessage", {
          when: formatRelativeTime(customer.lastMessageAt, i18n.language),
        })
      : null,
  ].filter(Boolean);

  return (
    <div className="shadow-elevation-card-rest bg-ui-bg-base flex min-w-0 flex-col gap-y-3 rounded-lg px-4 py-3">
      <CustomerChip customer={customer} channelOnly />
      <Text size="small" className="text-ui-fg-subtle">
        {stats.join(" · ")}
      </Text>
    </div>
  );
};
