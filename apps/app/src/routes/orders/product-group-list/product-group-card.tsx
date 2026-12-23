import type { ProductGroupGetResponseDto } from "@/hooks/api/product-groups";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CycleCell } from "./cycle-cell";
import { ProductGroupRowActions } from "./product-group-row-actions";

type Props = {
  group: ProductGroupGetResponseDto;
  number: Intl.NumberFormat;
};

/** A product group on a phone: name and ⋯, its cycle, then its purchases. */
export const ProductGroupCard: FC<Props> = ({ group, number }) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-start gap-y-1">
      <div className="flex w-full items-center justify-between gap-x-2">
        <Text size="small" weight="plus" className="min-w-0 truncate">
          {group.name}
        </Text>
        <ProductGroupRowActions group={group} />
      </div>
      <CycleCell group={group} />
      <Text size="small" className="text-ui-fg-subtle tabular-nums">
        {t("orders.groups.card.counts", {
          orders: number.format(group.confirmedOrders ?? 0),
          customers: number.format(group.customers ?? 0),
        })}
      </Text>
    </div>
  );
};
