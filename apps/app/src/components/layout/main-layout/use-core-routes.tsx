import { useOrderSettings } from "@/hooks/api/orders";
import { useWorkspace } from "@/hooks/api/workspace";
import {
  BellAlert,
  ChatBubbleLeftRight,
  ShoppingBag,
  Users,
} from "@medusajs/icons";
import type { INavItem } from "@repo/ui/layout";
import { useTranslation } from "react-i18next";

import { LazyFeatureHint } from "@/components/guide";
import { ROUTES } from "@/routes";
import { PausedConversationsBadge } from "./paused-conversations-badge";
import { PendingOrdersBadge } from "./pending-orders-badge";

/** The pages an owner opens every day, shared by the sidebar, the phone tabs
 * and the command palette. Agent and Kênh are in useSetupRoutes. */
export const useCoreRoutes = (): Omit<INavItem, "pathname">[] => {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const baseUrl = `/${workspace?.slug}`;
  const { enabled: ordersEnabled } = useOrderSettings(workspace?.slug ?? "");

  return [
    {
      label: t("conversations.title"),
      to: `${baseUrl}/${ROUTES.Conversations}`,
      icon: <ChatBubbleLeftRight />,
      ability: {
        action: "read",
        subject: "CONVERSATION",
      },
      hint: (
        <LazyFeatureHint
          feature="conversations"
          icon={<ChatBubbleLeftRight />}
        />
      ),
      badge: <PausedConversationsBadge />,
      foldItems: true,
      // Follow-ups are conversation work, so they sit here rather than under
      // Agents, which Sales and Marketing cannot open.
      items: [
        {
          label: t("followups.title"),
          to: `${baseUrl}/${ROUTES.Followups}`,
          icon: <BellAlert />,
          ability: {
            action: "read",
            subject: "CONVERSATION",
          },
        },
      ],
    },
    {
      label: t("customers.title"),
      to: `${baseUrl}/${ROUTES.Customers}`,
      icon: <Users />,
      ability: {
        action: "read",
        subject: "CUSTOMER",
      },
      foldItems: true,
      items: [
        {
          label: t("settings.customerTags.title"),
          to: `${baseUrl}/${ROUTES.CustomerTags}`,
        },
        {
          label: t("customers.suggestions.nav.label"),
          to: `${baseUrl}/${ROUTES.CustomerSuggestions}`,
          ability: {
            action: "manage",
            subject: "CUSTOMER",
          },
        },
      ],
    },
    // "Quản lý đơn hàng trong Ecbot" off: no Đơn hàng page, Nhóm hàng
    // stands alone for the repurchase reminders.
    ordersEnabled
      ? {
          label: t("orders.title"),
          to: `${baseUrl}/${ROUTES.Orders}`,
          icon: <ShoppingBag />,
          ability: {
            action: "read",
            subject: "ORDER",
          },
          badge: <PendingOrdersBadge />,
          foldItems: true,
          items: [
            {
              label: t("orders.groups.title"),
              to: `${baseUrl}/${ROUTES.ProductGroups}`,
              ability: {
                action: "read",
                subject: "ORDER",
              },
            },
          ],
        }
      : {
          label: t("orders.groups.title"),
          to: `${baseUrl}/${ROUTES.ProductGroups}`,
          icon: <ShoppingBag />,
          ability: {
            action: "read",
            subject: "ORDER",
          },
        },
  ];
};
