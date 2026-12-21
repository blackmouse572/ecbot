import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { OrderAmount } from "../components/order-amount";
import { PendingOrderActions } from "../components/pending-order-actions";
import { PendingOrderBadge } from "../components/pending-order-badge";
import { OrderSourceLabel } from "../components/order-source-label";

type Props = { order: OrderGetResponseDto };

/** An order on a phone (frame 16f): who, what, where to, and Chốt đơn. */
export const OrderCard: FC<Props> = ({ order }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const pending = order.status === "PENDING";
  const items = order.items
    .map((item) => `${item.name} ×${item.quantity}`)
    .join(", ");

  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex items-start justify-between gap-x-3">
        <div className="min-w-0">
          <Text size="small" weight="plus" className="truncate">
            {order.customerName ||
              order.phone ||
              order.customerPhone ||
              t("customers.list.unnamed")}
          </Text>
          <Text
            size="xsmall"
            className="text-ui-fg-subtle truncate tabular-nums"
          >
            {order.code} · {getShortDate(order.orderedAt)}
          </Text>
        </div>
        {pending && (order.needsReview || order.source === "CHAT") ? (
          <PendingOrderBadge order={order} />
        ) : (
          <OrderAmount order={order} className="shrink-0" />
        )}
      </div>
      {items && (
        <Text size="small" className="line-clamp-2 [overflow-wrap:anywhere]">
          {items}
        </Text>
      )}
      {order.address && (
        <Text size="xsmall" className="text-ui-fg-subtle truncate">
          {order.address}
        </Text>
      )}
      {pending ? (
        <PendingOrderActions order={order} fill />
      ) : (
        <OrderSourceLabel source={order.source} />
      )}
    </div>
  );
};
