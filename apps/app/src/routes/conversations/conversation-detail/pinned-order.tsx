import { useOrders } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import type { FC } from "react";
import { PinnedOrderRow } from "./pinned-order-row";

/**
 * Phones (Doop 03b): the customer's newest waiting order, pinned above the
 * composer. Tapping it opens the order; Chốt đơn closes it right here.
 */
export const PinnedOrder: FC<{ customerId: string }> = ({ customerId }) => {
  const { workspaceSlug } = useWorkspaceParams();
  const { orders, count } = useOrders(workspaceSlug, {
    customer: customerId,
    status: "PENDING",
  });

  if (!orders[0]) return null;

  return <PinnedOrderRow order={orders[0]} count={count} />;
};
