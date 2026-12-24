import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { useOrderActions } from "@/routes/orders/components/use-order-actions";
import { formatMoney } from "@/routes/orders/utils";
import { CheckMini } from "@medusajs/icons";
import { Button, Text, clx } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { QUICK_FILTER_ICONS } from "../constants";

const { Icon, tone } = QUICK_FILTER_ICONS.pendingOrder;

type Props = {
  order: OrderGetResponseDto;
  /** All the customer's waiting orders; the ones not shown read as +N. */
  count: number;
};

/** One pinned order: code, amount and first item, opens on tap. */
export const PinnedOrderRow: FC<Props> = ({ order, count }) => {
  const { t, i18n } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const canUpdate = useAbility().can("update", "ORDER");
  const { confirm, isGuess, isConfirming } = useOrderActions(order);
  const [first] = order.items;

  return (
    <div className="border-ui-border-base relative flex items-center gap-x-3 border-t px-3 py-2">
      <span
        aria-hidden
        className={clx(
          "flex size-8 shrink-0 items-center justify-center rounded-md",
          tone,
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          to={`/${workspaceSlug}/${ROUTES.Orders}/${order.id}`}
          // Stretched over the whole row, so a tap anywhere opens the order.
          className="txt-compact-small-plus block truncate tabular-nums after:absolute after:inset-0"
        >
          {order.code}
          {order.total > 0 &&
            ` · ${formatMoney(order.total, order.currency, i18n.language)}`}
          {count > 1 && <span className="text-ui-fg-muted"> +{count - 1}</span>}
        </Link>
        <Text size="xsmall" className="text-ui-fg-subtle truncate">
          {t("orders.status.PENDING")}
          {first && ` · ${first.name} ×${first.quantity}`}
        </Text>
      </div>
      {canUpdate && (
        <Button
          size="small"
          className="relative shrink-0"
          onClick={() => void confirm()}
          isLoading={isConfirming}
        >
          <CheckMini />
          {isGuess ? t("purchases.maybe.confirm") : t("orders.actions.confirm")}
        </Button>
      )}
    </div>
  );
};
