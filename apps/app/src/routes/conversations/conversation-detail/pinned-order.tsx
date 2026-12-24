import { useOrderSettings, useOrders } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAbility } from "@repo/auth";
import type { FC } from "react";
import { PinnedOrderRow } from "./pinned-order-row";

/**
 * Phones (Doop 03b): the customer's newest waiting order, pinned above the
 * composer. Tapping it opens the order; Chốt đơn closes it right here.
 */
export const PinnedOrder: FC<{ customerId: string }> = ({ customerId }) => {
  const { workspaceSlug } = useWorkspaceParams();
  const { enabled: ordersOn } = useOrderSettings(workspaceSlug);
  const canRead = useAbility().can("read", "ORDER");
  // Same query as the customer column's Đơn chờ chốt, so they share a fetch.
  const { orders, count } = useOrders(
    workspaceSlug,
    { customer: customerId, status: "PENDING", perPage: 100 },
    { enabled: ordersOn && canRead },
  );

  if (!ordersOn || !canRead || !orders[0]) return null;

  return <PinnedOrderRow order={orders[0]} count={count} />;
};
