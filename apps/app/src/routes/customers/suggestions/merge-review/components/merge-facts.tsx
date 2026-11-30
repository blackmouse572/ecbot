import { channelOf } from "@/components/platform-icon/channel-catalog";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import type { CustomerMergeSuggestionGetResponseDto } from "@/hooks/api/customer-merge-suggestions";
import { useCustomerTagList } from "@/hooks/api/customer-tags";
import {
  ToneIcon,
  type Tone,
} from "@/routes/customers/customer-detail/components/tone-icon";
import { ORDER_DEFAULT_CURRENCY } from "@/routes/orders/constants";
import { formatMoney } from "@/routes/orders/utils";
import { Heading, Text } from "@medusajs/ui";
import {
  IconBellOff,
  IconMessageCircle,
  IconShoppingBag,
  IconTag,
} from "@tabler/icons-react";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { mergedTotals } from "../../utils";

interface Props {
  suggestion: CustomerMergeSuggestionGetResponseDto;
  /** The merged profile's name, as the operator picked it. */
  name: string;
}

/** "Sau khi gộp": what the kept profile ends up with. */
export const MergeFacts: FC<Props> = ({ suggestion, name }) => {
  const { t, i18n } = useTranslation();
  const { tags } = useCustomerTagList();
  const totals = mergedTotals(suggestion);
  const tagNames = tags
    .filter((tag) => totals.tagIds.includes(tag.id))
    .map((tag) => tag.name);
  const optedOutName =
    totals.optedOutBy?.name?.trim() || t("customers.list.unnamed");

  return (
    <section className="flex flex-col gap-y-3">
      <Heading level="h3">
        {t("customers.suggestions.review.after", { name })}
      </Heading>
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        <Fact
          tone="blue"
          icon={<IconMessageCircle />}
          title={t("customers.suggestions.review.facts.conversations", {
            count: totals.conversations,
            channels: totals.channels.length,
          })}
          // SAFETY: the API fills `channels` with account types.
          meta={[
            ...new Set(
              totals.channels.map((c) => channelOf(c as AccountType).label),
            ),
          ].join(", ")}
        />
        <Fact
          tone="green"
          icon={<IconShoppingBag />}
          title={
            totals.orders
              ? t("customers.suggestions.review.facts.orders", {
                  count: totals.orders,
                  total: formatMoney(
                    totals.orderTotal,
                    ORDER_DEFAULT_CURRENCY,
                    i18n.language,
                  ),
                })
              : t("customers.suggestions.meta.noOrders")
          }
        />
        <Fact
          tone="grey"
          icon={<IconTag />}
          title={
            totals.tagIds.length
              ? t("customers.suggestions.review.facts.tags", {
                  count: totals.tagIds.length,
                })
              : t("customers.suggestions.review.facts.noTags")
          }
          meta={tagNames.join(", ")}
        />
        {totals.optedOutBy && (
          <Fact
            tone="orange"
            icon={<IconBellOff />}
            title={t("customers.suggestions.review.facts.optedOut")}
            meta={t("customers.suggestions.review.facts.optedOutFrom", {
              name: optedOutName,
            })}
          />
        )}
      </div>
    </section>
  );
};

const Fact: FC<{
  tone: Tone;
  icon: ReactNode;
  title: string;
  meta?: string;
}> = ({ tone, icon, title, meta }) => (
  <div className="flex items-start gap-x-3">
    <ToneIcon tone={tone}>{icon}</ToneIcon>
    <div className="flex min-w-0 flex-col">
      <Text size="small" weight="plus" className="tabular-nums">
        {title}
      </Text>
      {meta && (
        <Text size="small" className="text-ui-fg-subtle">
          {meta}
        </Text>
      )}
    </div>
  </div>
);
