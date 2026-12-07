import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { OrderSourceLabel } from "../components/order-source-label";
import { OrderStatusBadge } from "../components/order-status-badge";
import { formatMoney, orderedAtLabel } from "../utils";

/** An order on a phone: code and status, customer and total, source and time. */
export const OrderCard: FC<{ order: OrderGetResponseDto }> = ({ order }) => {
  const { t, i18n } = useTranslation();
  const when = orderedAtLabel(order.orderedAt, i18n.language);

  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex items-center justify-between gap-x-2">
        <span className="code-label font-mono">{order.code}</span>
        <OrderStatusBadge status={order.status} />
      </div>
      <div className="flex items-center justify-between gap-x-2">
        <Text size="small" className="truncate">
          {order.customerName || t("orders.noName")}
        </Text>
        <Text size="small" weight="plus" className="tabular-nums">
          {formatMoney(order.total, order.currency, i18n.language)}
        </Text>
      </div>
      <div className="flex items-center justify-between gap-x-2">
        <OrderSourceLabel source={order.source} />
        <Text size="xsmall" className="text-ui-fg-muted whitespace-nowrap">
          {when.when === "earlier"
            ? when.date
            : t(`orders.date.${when.when}`, { time: when.time })}
        </Text>
      </div>
    </div>
  );
};
