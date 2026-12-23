import { CustomerAvatar } from "@/components/common/customer-avatar";
import {
  type AccountType,
  PlatformIcon,
} from "@/components/platform-icon/platform-icon";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { getAvatarFallback } from "@/components/utils/avatar-fallback";
import type { CustomerMergeSuggestionCustomerSummaryDto } from "@/hooks/api/customer-merge-suggestions";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  customer: CustomerMergeSuggestionCustomerSummaryDto;
  /** Only the channel under the name, when the history shows elsewhere. */
  channelOnly?: boolean;
}

/** Avatar with the first channel's logo, the name, then channel and history. */
export const CustomerChip: FC<Props> = ({ customer, channelOnly }) => {
  const { t } = useTranslation();
  const name = customer.name?.trim() || t("customers.list.unnamed");
  // SAFETY: the API fills `channels` with account types.
  const channel = customer.channels?.[0] as AccountType | undefined;
  const history = channelOnly
    ? []
    : [
        t("customers.list.conversationCount", {
          count: customer.conversationCount ?? 0,
        }),
        customer.orderCount
          ? t("customers.suggestions.meta.orderCount", {
              count: customer.orderCount,
            })
          : null,
      ];
  const meta = [channel ? channelOf(channel).label : null, ...history].filter(
    Boolean,
  );

  return (
    <div className="flex min-w-0 items-center gap-x-3">
      <div className="relative shrink-0">
        <CustomerAvatar
          seed={customer.id}
          size="base"
          fallback={getAvatarFallback(customer.name ?? name, {
            upperCase: true,
          })}
        />
        <PlatformIcon
          type={channel}
          size={14}
          className="ring-ui-bg-base absolute -bottom-0.5 -right-0.5 ring-2"
        />
      </div>
      <div className="flex min-w-0 flex-col">
        <Text size="small" weight="plus" leading="compact" className="truncate">
          {name}
        </Text>
        <Text
          size="small"
          leading="compact"
          className="text-ui-fg-subtle truncate"
        >
          {meta.join(" · ")}
        </Text>
      </div>
    </div>
  );
};
