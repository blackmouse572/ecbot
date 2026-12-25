import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { lacksPrice } from "../utils";

type Props = {
  order: Pick<OrderGetResponseDto, "source" | "needsReview" | "items">;
};

/**
 * Chờ chốt's Nguồn: Bot ghi đơn, Cần kiểm tra (with why) or Có thể đã mua
 * (Ecbot's guess from the conversation).
 *
 * Medusa's StatusBadge lets its dot box shrink, so a squeezed badge pushes
 * the dot against the label: `shrink-0` keeps the badge and dot box whole.
 */
export const PendingOrderBadge: FC<Props> = ({ order }) => {
  const { t } = useTranslation();

  if (order.needsReview) {
    return (
      <div className="flex shrink-0 flex-col items-start gap-y-1">
        <StatusBadge
          color="red"
          className="shrink-0 whitespace-nowrap [&>div]:shrink-0"
        >
          {t("orders.pending.needsReview")}
        </StatusBadge>
        <Text size="xsmall" className="text-ui-fg-subtle">
          {lacksPrice(order)
            ? t("orders.pending.noPrice")
            : t("orders.pending.unsure")}
        </Text>
      </div>
    );
  }

  if (order.source === "CHAT") {
    return (
      <StatusBadge
        color="orange"
        className="shrink-0 whitespace-nowrap [&>div]:shrink-0"
      >
        {t("orders.pending.maybe")}
      </StatusBadge>
    );
  }

  return (
    <StatusBadge
      color="blue"
      className="shrink-0 whitespace-nowrap [&>div]:shrink-0"
    >
      {t(`orders.pending.from.${order.source}`)}
    </StatusBadge>
  );
};
