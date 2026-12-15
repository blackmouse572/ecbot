import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { formatMoney } from "@/routes/orders/utils";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PurchaseSourceLabel } from "./purchase-source-label";

/** One purchase: product group, date, amount and where it came from. */
export const PurchaseRow: FC<{ purchase: OrderGetResponseDto }> = ({
  purchase,
}) => {
  const { t, i18n } = useTranslation();
  const { getShortDate } = useDate();
  const group = purchase.items.find(
    (item) => item.productGroupName,
  )?.productGroupName;

  return (
    <li className="flex flex-col gap-y-1 px-3 py-2.5">
      <div className="flex items-center justify-between gap-x-2">
        <Text
          size="small"
          weight={group ? "plus" : "regular"}
          className={group ? "truncate" : "text-ui-fg-muted truncate"}
        >
          {group ?? t("purchases.noGroup")}
        </Text>
        <Text size="xsmall" className="text-ui-fg-muted shrink-0 tabular-nums">
          {getShortDate(purchase.orderedAt)}
        </Text>
      </div>
      <div className="flex items-center justify-between gap-x-2">
        <Text
          size="small"
          className={
            purchase.total > 0 ? "tabular-nums" : "text-ui-fg-muted truncate"
          }
        >
          {purchase.total > 0
            ? formatMoney(purchase.total, purchase.currency, i18n.language)
            : t("purchases.noAmount")}
        </Text>
        <PurchaseSourceLabel source={purchase.source} />
      </div>
    </li>
  );
};
