import { AnimatedItem } from "@/components/animated-list";
import { useConversations } from "@/hooks/api/conversations";
import { useCustomerMarketingEvents } from "@/hooks/api/customer-marketing";
import { useOrders } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import { AnimatePresence } from "motion/react";
import { useMemo, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { buildActivity } from "../build-activity";
import { CUSTOMER_ACTIVITY_PAGE } from "../constants";
import type { CustomerActivityFilter } from "../types";
import { ActivityRow } from "./activity-row";

const KEY = "customers.detail.activity";

/**
 * Everything that happened with the customer, newest first, in one list.
 * The page's tabs split messages, purchases and marketing, so the list has
 * no filter of its own; `only` pins one kind, for a tab.
 */
export const CustomerActivity: FC<{
  customerId: string;
  /** The Tiếp thị tab; the other kinds have no label of their own now. */
  only?: Extract<CustomerActivityFilter, "marketing">;
}> = ({ customerId, only }) => {
  const { t } = useTranslation();
  const ability = useAbility();
  const { workspaceSlug } = useWorkspaceParams();
  const filter = only ?? "all";
  const [shown, setShown] = useState(CUSTOMER_ACTIVITY_PAGE);

  const canReadOrders = ability.can("read", "ORDER");
  // Same query as the conversations list and the contact card.
  const { conversations } = useConversations({
    customer: customerId,
    perPage: 100,
    orderBy: "lastMessageAt",
    orderDirection: "DESC",
  });
  const { orders } = useOrders(
    workspaceSlug,
    { customer: customerId, perPage: 100 },
    { enabled: canReadOrders },
  );
  const { events } = useCustomerMarketingEvents(customerId);

  const items = useMemo(
    () =>
      buildActivity(
        { conversations, orders: canReadOrders ? orders : [], events },
        filter,
      ),
    [conversations, orders, events, filter, canReadOrders],
  );

  return (
    <Container className="flex flex-col gap-y-4 px-6 py-4">
      <div className="flex items-center justify-between gap-2">
        <Heading level="h2">
          {only ? t(`${KEY}.filters.${only}`) : t(`${KEY}.title`)}
        </Heading>
        {items.length > 0 && (
          <Text size="small" className="text-ui-fg-muted tabular-nums">
            {t(`${KEY}.count`, { count: items.length })}
          </Text>
        )}
      </div>

      {items.length === 0 ? (
        <Text size="small" className="text-ui-fg-muted">
          {t(`${KEY}.empty`)}
        </Text>
      ) : (
        // Lines added later (Xem thêm, a new message) open in, like the
        // conversation panel's lists; the first load stays still.
        <ul className="flex flex-col">
          <AnimatePresence initial={false}>
            {items.slice(0, shown).map((item) => (
              <AnimatedItem
                key={`${item.kind}:${item.id}`}
                variant="row"
                className="group"
              >
                <ActivityRow item={item} />
              </AnimatedItem>
            ))}
          </AnimatePresence>
        </ul>
      )}

      {items.length > shown && (
        <Button
          size="small"
          variant="transparent"
          className="self-center"
          onClick={() => setShown((count) => count + CUSTOMER_ACTIVITY_PAGE)}
        >
          {t(`${KEY}.more`)}
        </Button>
      )}
    </Container>
  );
};
