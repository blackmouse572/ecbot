import {
  useFreeWindowLeft,
  useMarketingDate,
  useMarketingEventText,
} from "@/components/customer-marketing";
import { useConversations } from "@/hooks/api/conversations";
import { useCustomerMarketing } from "@/hooks/api/customer-marketing";
import { useCustomerOrderSummary, useOrders } from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ORDER_DEFAULT_CURRENCY } from "@/routes/orders/constants";
import { formatMoney } from "@/routes/orders/utils";
import { StatusBadge } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { StatTile } from "./stat-tile";

const KEY = "customers.detail.stats";

/**
 * What the customer bought (total, how many, when last), when they last
 * wrote, and whether offers may go out: three tiles in a row, one card of
 * three on a phone (Doop 04b, 04c).
 */
export const CustomerStats: FC<{ customerId: string }> = ({ customerId }) => {
  const { t, i18n } = useTranslation();
  const ability = useAbility();
  const { workspaceSlug } = useWorkspaceParams();
  const formatDate = useMarketingDate();
  const { formatDate: formatDay } = useDate();
  const toText = useMarketingEventText();
  const windowLeft = useFreeWindowLeft();
  const canReadOrders = ability.can("read", "ORDER");

  const { summary } = useCustomerOrderSummary(
    workspaceSlug,
    canReadOrders ? customerId : "",
  );
  // Same query as the Hoạt động card, so it comes from the cache.
  const { orders } = useOrders(
    workspaceSlug,
    { customer: customerId, perPage: 100 },
    { enabled: canReadOrders },
  );
  const { conversations } = useConversations({
    customer: customerId,
    perPage: 100,
    orderBy: "lastMessageAt",
    orderDirection: "DESC",
  });
  const { marketing } = useCustomerMarketing(customerId);

  const lastOrder = orders
    .filter((order) => order.status === "CONFIRMED")
    .sort(
      (a, b) =>
        new Date(b.orderedAt).getTime() - new Date(a.orderedAt).getTime(),
    )[0];
  const latest = conversations[0];
  const lastMessageAt = latest?.lastMessageAt;
  const window = marketing?.freeWindows.find(
    (w) => w.channel === (latest?.account as A)?.type,
  );

  const windowHint = () => {
    const time = windowLeft(window?.openUntil);

    if (time === undefined) return undefined;

    return time === null
      ? t(`${KEY}.windowClosed`)
      : t(`${KEY}.windowOpen`, { time });
  };

  const consentEvent = marketing?.permissionEvent;
  const consentReason = consentEvent ? toText(consentEvent).reason : null;

  const bought = summary?.confirmedOrders ?? 0;

  return (
    <div className="shadow-elevation-card-rest bg-ui-bg-base flex divide-x overflow-hidden rounded-lg sm:gap-3 sm:divide-x-0 sm:overflow-visible sm:bg-transparent sm:shadow-none">
      {canReadOrders && (
        <StatTile
          label={t(`${KEY}.purchases`)}
          value={
            bought > 0
              ? formatMoney(
                  summary?.totalSpent ?? 0,
                  ORDER_DEFAULT_CURRENCY,
                  i18n.language,
                )
              : t(`${KEY}.notBought`)
          }
          hint={
            bought > 0 &&
            lastOrder &&
            t(`${KEY}.boughtHint`, {
              count: bought,
              date: formatDay(new Date(lastOrder.orderedAt), "dd/MM"),
            })
          }
        />
      )}
      <StatTile
        label={t(`${KEY}.lastActive`)}
        value={lastMessageAt ? formatDate(lastMessageAt) : "–"}
        hint={windowHint()}
      />
      {marketing && (
        <StatTile
          label={t(`${KEY}.consent`)}
          value={
            // Khó chịu stops every offer, whatever the permission says; the
            // side panel reads it the same way.
            marketing.hostile ? (
              <StatusBadge color="red">
                {t(`${KEY}.consentHostile`)}
              </StatusBadge>
            ) : (
              t(`customerMarketing.permission.${marketing.permission}`)
            )
          }
          hint={
            consentEvent &&
            [formatDate(consentEvent.createdAt), consentReason]
              .filter(Boolean)
              .join(", ")
          }
        />
      )}
    </div>
  );
};
