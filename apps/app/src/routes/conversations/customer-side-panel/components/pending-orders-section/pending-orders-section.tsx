import { useOrders } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading, Text } from "@medusajs/ui";
import { type FC, useId } from "react";
import { useTranslation } from "react-i18next";
import { MaybePurchaseCard } from "./maybe-purchase-card";
import { PendingOrderCard } from "./pending-order-card";

/**
 * Đơn chờ chốt, at the top of the customer column (Doop 03a, 03c): every
 * order of this customer that waits for staff. Bot orders get Chốt đơn,
 * Ecbot's guesses from the chat get Xác nhận or Không phải.
 */
export const PendingOrdersSection: FC<{ customerId: string }> = ({
  customerId,
}) => {
  const { t } = useTranslation();
  const titleId = useId();
  const { workspaceSlug } = useWorkspaceParams();
  const { orders, count } = useOrders(workspaceSlug, {
    customer: customerId,
    status: "PENDING",
  });

  if (!orders.length) return null;

  return (
    <section
      aria-labelledby={titleId}
      className="border-ui-border-base flex flex-col gap-y-2.5 border-b px-4 py-4"
    >
      <div className="flex items-center justify-between gap-x-2">
        <Heading level="h3" id={titleId}>
          {t("conversations.list.quick.pendingOrder")}
        </Heading>
        <Text size="small" className="text-ui-fg-muted tabular-nums">
          {count}
        </Text>
      </div>
      {orders.map((order) =>
        order.source === "CHAT" ? (
          <MaybePurchaseCard key={order.id} purchase={order} />
        ) : (
          <PendingOrderCard key={order.id} order={order} />
        ),
      )}
    </section>
  );
};
