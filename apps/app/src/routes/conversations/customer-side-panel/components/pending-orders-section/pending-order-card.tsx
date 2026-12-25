import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { OrderAmount } from "@/routes/orders/components/order-amount";
import { OrderItemsCell } from "@/routes/orders/components/order-items-cell";
import { PendingOrderBadge } from "@/routes/orders/components/pending-order-badge";
import { useOrderActions } from "@/routes/orders/components/use-order-actions";
import { CheckMini, EllipsisHorizontal } from "@medusajs/icons";
import { Button, DropdownMenu, IconButton, Text } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/**
 * An order the bot saved in chat: what, how much, and Sửa, Chốt đơn and
 * Hủy đơn (in ⋯, since it can't be undone) for staff who may change orders.
 */
export const PendingOrderCard: FC<{ order: OrderGetResponseDto }> = ({
  order,
}) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const canUpdate = useAbility().can("update", "ORDER");
  const { confirm, cancel, isConfirming, isCancelling } =
    useOrderActions(order);

  return (
    <div className="bg-ui-bg-base shadow-borders-base flex flex-col gap-y-2 rounded-lg px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Text
          size="small"
          weight="plus"
          className="min-w-0 truncate tabular-nums"
        >
          {order.code}
        </Text>
        <PendingOrderBadge order={order} />
      </div>
      <OrderItemsCell order={order} />
      <div className="flex items-center justify-between gap-x-2">
        <Text size="xsmall" className="text-ui-fg-muted tabular-nums">
          {getShortDate(order.orderedAt)}
        </Text>
        <OrderAmount order={order} />
      </div>
      {canUpdate && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button size="small" variant="secondary" asChild>
            <Link to={`/${workspaceSlug}/${ROUTES.Orders}/${order.id}/edit`}>
              {t("orders.actions.edit")}
            </Link>
          </Button>
          <Button
            size="small"
            onClick={() => void confirm()}
            isLoading={isConfirming}
            disabled={isCancelling}
          >
            <CheckMini />
            {t("orders.actions.confirm")}
          </Button>
          <DropdownMenu>
            <DropdownMenu.Trigger asChild>
              <IconButton
                size="small"
                aria-label={t("conversations.customer.panel.actions.more")}
              >
                <EllipsisHorizontal />
              </IconButton>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              <DropdownMenu.Item
                onClick={() => void cancel()}
                disabled={isConfirming || isCancelling}
                className="text-ui-fg-error"
              >
                {t("orders.actions.cancelOrder")}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
};
