import { useCustomerOrderSummary, useOrders } from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ORDER_DEFAULT_CURRENCY } from "@/routes/orders/constants";
import { formatMoney } from "@/routes/orders/utils";
import { Skeleton } from "@repo/ui/common-components";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { AddPurchasePopover } from "./add-purchase-popover";
import { MaybePurchaseCard } from "./maybe-purchase-card";
import { PurchaseRow } from "./purchase-row";

const LATEST = 5;

/**
 * Lần mua: what the customer bought and when, so marketing nudges them at
 * the right time. Ecbot records purchases, it does not take orders.
 */
export const PurchasesSection: FC<{ customerId: string }> = ({
  customerId,
}) => {
  const { t, i18n } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const { summary } = useCustomerOrderSummary(workspaceSlug, customerId);
  const maybe = useOrders(workspaceSlug, {
    customer: customerId,
    status: "PENDING",
  });
  const bought = useOrders(workspaceSlug, {
    customer: customerId,
    status: "CONFIRMED",
    perPage: LATEST,
  });

  const currency = bought.orders[0]?.currency ?? ORDER_DEFAULT_CURRENCY;
  const empty =
    summary?.confirmedOrders === 0 && !maybe.isLoading && !maybe.count;

  return (
    <div className="flex flex-col gap-y-3">
      {!summary ? (
        <Skeleton className="h-14 w-full rounded-lg" />
      ) : empty ? (
        <Text size="small" className="text-ui-fg-muted">
          {t("purchases.none")}
        </Text>
      ) : (
        <dl className="shadow-borders-base divide-ui-border-base bg-ui-bg-base divide-y rounded-lg">
          {[
            {
              label: t("purchases.stats.count"),
              value: summary.confirmedOrders.toLocaleString(i18n.language),
            },
            {
              label: t("purchases.stats.last"),
              value: getShortDate(summary.lastOrderedAt),
            },
            {
              label: t("purchases.stats.spent"),
              value: formatMoney(summary.totalSpent, currency, i18n.language),
            },
          ].map(({ label, value }) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-x-2 px-3 py-2"
            >
              <dt className="txt-compact-small text-ui-fg-muted whitespace-nowrap">
                {label}
              </dt>
              <dd className="txt-compact-small-plus truncate tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {maybe.orders.map((purchase) => (
        <MaybePurchaseCard key={purchase.id} purchase={purchase} />
      ))}

      {bought.orders.length > 0 && (
        <ul className="shadow-borders-base divide-ui-border-base bg-ui-bg-base divide-y rounded-lg">
          {bought.orders.map((purchase) => (
            <PurchaseRow key={purchase.id} purchase={purchase} />
          ))}
        </ul>
      )}

      <AddPurchasePopover customerId={customerId} />
    </div>
  );
};
