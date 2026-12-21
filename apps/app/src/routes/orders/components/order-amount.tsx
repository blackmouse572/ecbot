import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { Text, clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { formatMoney, lacksPrice } from "../utils";

type Props = {
  order: Pick<OrderGetResponseDto, "items" | "total" | "currency">;
  className?: string;
};

/** Số tiền, or "Chưa có giá" when an item came without one. */
export const OrderAmount: FC<Props> = ({ order, className }) => {
  const { t, i18n } = useTranslation();

  if (lacksPrice(order) && !order.total) {
    return (
      <Text size="small" className={clx("text-ui-fg-muted", className)}>
        {t("orders.list.noPrice")}
      </Text>
    );
  }

  return (
    <Text
      size="small"
      weight="plus"
      className={clx("whitespace-nowrap tabular-nums", className)}
    >
      {formatMoney(order.total, order.currency, i18n.language)}
    </Text>
  );
};
