import type { ProductGroupGetResponseDto } from "@/hooks/api/product-groups";
import { PencilSquare } from "@medusajs/icons";
import { Badge, Tooltip } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ORDER_CONSTANTS } from "../constants";

/**
 * Chu kỳ mua lại: the cycle the group uses and where it came from (Ecbot
 * learned it, or the shop set it). The cell opens the edit drawer.
 */
export const CycleCell: FC<{ group: ProductGroupGetResponseDto }> = ({
  group,
}) => {
  const { t } = useTranslation();
  const to = `${group.id}/edit`;

  if (!group.repurchaseDays) {
    return (
      <Link
        to={to}
        className="txt-compact-small text-ui-fg-muted hover:text-ui-fg-subtle"
      >
        {t("orders.groups.noCycle")}
      </Link>
    );
  }

  const learned =
    !!group.learnedRepurchaseDays &&
    group.learnedRepurchaseDays === group.repurchaseDays;
  const pairs = group.repurchasePairs ?? 0;
  const min = ORDER_CONSTANTS.LEARNED_CYCLE_MIN_PAIRS;
  const how = learned
    ? t("orders.groups.fromPairs", { count: pairs })
    : pairs >= min
      ? t("orders.groups.learnsNext")
      : t("orders.groups.needPairs", { count: min - pairs });

  return (
    <Tooltip content={how}>
      <Link
        to={to}
        className="hover:bg-ui-bg-base-hover group/cycle -mx-2 inline-flex items-center gap-x-2 rounded-md px-2 py-1 whitespace-nowrap"
      >
        <span className="txt-compact-small tabular-nums">
          {t("orders.groups.days", { count: group.repurchaseDays })}
        </span>
        <Badge size="2xsmall" color={learned ? "purple" : "grey"}>
          {t(
            learned
              ? "orders.groups.source.learned"
              : "orders.groups.source.yours",
          )}
        </Badge>
        <PencilSquare className="text-ui-fg-muted invisible group-hover/cycle:visible" />
      </Link>
    </Tooltip>
  );
};
