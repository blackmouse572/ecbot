import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = { order: Pick<OrderGetResponseDto, "items"> };

/** Hàng: the first item with its quantity, the others under it. */
export const OrderItemsCell: FC<Props> = ({ order }) => {
  const { t } = useTranslation();
  const [first, ...rest] = order.items;

  if (!first) {
    return (
      <Text size="small" className="text-ui-fg-muted">
        {t("orders.list.noItems")}
      </Text>
    );
  }

  return (
    <div className="flex min-w-0 flex-col">
      <Text size="small" className="truncate">
        {first.name}
        {first.quantity > 1 && ` ×${first.quantity}`}
      </Text>
      {rest.length > 0 && (
        <Text size="xsmall" className="text-ui-fg-subtle truncate">
          {rest.map((item) => `${item.name} ×${item.quantity}`).join(", ")}
        </Text>
      )}
    </div>
  );
};
