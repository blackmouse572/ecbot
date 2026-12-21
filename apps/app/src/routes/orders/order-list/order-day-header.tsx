import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { daySums, formatMoney, orderDay } from "../utils";
import { useDayLabel } from "./use-day-label";

type Props = {
  order: OrderGetResponseDto;
  /** The orders on this page; a day's count and total add up these. */
  orders: OrderGetResponseDto[];
};

/** A day's heading in Đã chốt: its name, and how many orders for how much. */
export const OrderDayHeader: FC<Props> = ({ order, orders }) => {
  const { t, i18n } = useTranslation();
  const label = useDayLabel()(order.orderedAt);
  const sums = daySums(orders, orderDay(order.orderedAt));

  return (
    <div className="flex items-center justify-between gap-x-3">
      <Text size="small" weight="plus" className="first-letter:uppercase">
        {label.name}
        {label.day && (
          <span className="text-ui-fg-subtle font-normal"> · {label.day}</span>
        )}
      </Text>
      <Text size="small" className="text-ui-fg-subtle tabular-nums">
        {t("orders.list.dayCount", { count: sums.count })} ·{" "}
        <span className="text-ui-fg-base font-medium">
          {formatMoney(sums.total, order.currency, i18n.language)}
        </span>
      </Text>
    </div>
  );
};
