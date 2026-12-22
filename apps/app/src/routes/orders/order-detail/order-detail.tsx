import { RouteDrawer, useRouteModal } from "@/components/modals";
import {
  useOrder,
  useUpdateOrder,
  type OrderGetResponseDto,
} from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { ROUTES } from "@/routes/constants";
import { ChatBubbleLeftRight, CheckMini, PencilSquare } from "@medusajs/icons";
import { useAbility } from "@repo/auth";
import {
  Button,
  Heading,
  Label,
  StatusBadge,
  Switch,
  Text,
  clx,
  toast,
} from "@medusajs/ui";
import { FormSkeleton, NoRecords } from "@repo/ui/common-components";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useParams } from "react-router-dom";
import { OrderSourceLabel } from "../components/order-source-label";
import { PendingOrderBadge } from "../components/pending-order-badge";
import { useOrderActions } from "../components/use-order-actions";
import { ORDER_STATUS_COLOR } from "../constants";
import { formatMoney } from "../utils";

/** An order in a drawer (frame 16c): its items, where it goes, and Chốt đơn. */
export const OrderDetail = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const { workspaceSlug } = useWorkspaceParams();
  const { orderId = "" } = useParams<{ orderId: string }>();
  const { order, isLoading, isError, error } = useOrder(workspaceSlug, orderId);

  if (isError && readApiError(error).status !== 404) {
    throw error;
  }

  return (
    <RouteDrawer prev={{ pathname: "..", search: location.search }}>
      {/* The header column needs min-w-0, or a long code cannot truncate and
          pushes the close button out. */}
      <RouteDrawer.Header className="min-w-0">
        <div className="flex min-w-0 items-center gap-x-2">
          <RouteDrawer.Title asChild>
            <Heading className="truncate tabular-nums">
              {order?.code ?? t("orders.title")}
            </Heading>
          </RouteDrawer.Title>
          {order && (
            <StatusBadge
              color={ORDER_STATUS_COLOR[order.status]}
              className="shrink-0"
            >
              {t(`orders.status.${order.status}`)}
            </StatusBadge>
          )}
        </div>
        <RouteDrawer.Description className="sr-only">
          {t("orders.detail.description")}
        </RouteDrawer.Description>
      </RouteDrawer.Header>
      {isLoading ? (
        <RouteDrawer.Body className="p-6">
          <FormSkeleton label={t("general.loading")} />
        </RouteDrawer.Body>
      ) : !order ? (
        <RouteDrawer.Body className="p-6">
          <NoRecords
            title={t("orders.detail.notFoundTitle")}
            message={t("orders.detail.notFoundMessage")}
          />
        </RouteDrawer.Body>
      ) : (
        <OrderBody order={order} />
      )}
    </RouteDrawer>
  );
};

const OrderBody: FC<{ order: OrderGetResponseDto }> = ({ order }) => {
  const { t, i18n } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { getShortDate } = useDate();
  const phone = order.phone || order.customerPhone;
  const name = order.customerName || t("customers.list.unnamed");
  const money = (amount: number) =>
    formatMoney(amount, order.currency, i18n.language);
  // Ecbot's guess keeps the customer's words in the note.
  const isGuess = order.source === "CHAT" && order.status === "PENDING";
  const canUpdate = useAbility().can("update", "ORDER");

  return (
    <>
      <RouteDrawer.Body className="flex flex-1 flex-col gap-y-6 overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <Text size="small" weight="plus" className="truncate">
              {name}
            </Text>
            <Text size="small" className="text-ui-fg-subtle tabular-nums">
              {[phone, getShortDate(order.orderedAt)]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          </div>
          {order.conversationId && (
            <Button size="small" variant="secondary" asChild>
              <Link
                to={`/${workspaceSlug}/${ROUTES.Conversations}/${order.conversationId}`}
              >
                <ChatBubbleLeftRight />
                {t("orders.detail.openConversation")}
              </Link>
            </Button>
          )}
        </div>

        <Section title={t("orders.columns.items")}>
          {order.items.map((item) => (
            <Line
              key={item.id}
              label={
                <>
                  {item.name}
                  <span className="text-ui-fg-muted"> ×{item.quantity}</span>
                </>
              }
              value={
                item.unitPrice == null ? (
                  <span className="text-ui-fg-muted">
                    {t("orders.list.noPrice")}
                  </span>
                ) : (
                  money(item.unitPrice * item.quantity)
                )
              }
            />
          ))}
          <Line
            strong
            label={t("orders.detail.total")}
            value={money(order.total)}
          />
        </Section>

        {(order.address || phone || (order.note && !isGuess)) && (
          <Section title={t("orders.detail.delivery")}>
            {order.address && (
              <Line
                muted
                label={t("orders.columns.address")}
                value={order.address}
              />
            )}
            <Line
              muted
              label={t("orders.detail.recipient")}
              value={[name, phone].filter(Boolean).join(" · ")}
            />
            {order.note && !isGuess && (
              <Line muted label={t("orders.detail.note")} value={order.note} />
            )}
          </Section>
        )}

        {isGuess && order.note && (
          <div className="flex flex-col gap-y-2">
            <Text size="small" weight="plus">
              {t("orders.detail.quote")}
            </Text>
            <blockquote className="border-ui-border-strong txt-small text-ui-fg-subtle border-l-2 pl-2">
              {order.note}
            </blockquote>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {order.status === "PENDING" ? (
            <PendingOrderBadge order={order} />
          ) : (
            <OrderSourceLabel source={order.source} />
          )}
        </div>

        {order.status === "CONFIRMED" && <DeliveredSwitch order={order} />}
      </RouteDrawer.Body>
      {order.status !== "CANCELLED" && canUpdate && (
        <OrderFooter order={order} />
      )}
    </>
  );
};

const Section: FC<{ title: string; children: ReactNode }> = ({
  title,
  children,
}) => (
  <div className="flex flex-col gap-y-2">
    <Text size="small" weight="plus">
      {title}
    </Text>
    <div className="shadow-elevation-card-rest bg-ui-bg-component divide-y rounded-lg">
      {children}
    </div>
  </div>
);

const Line: FC<{
  label: ReactNode;
  value: ReactNode;
  strong?: boolean;
  muted?: boolean;
}> = ({ label, value, strong, muted }) => (
  <div className="flex items-start justify-between gap-x-4 px-3 py-2.5">
    <Text
      size="small"
      weight={strong ? "plus" : "regular"}
      className={
        muted
          ? "text-ui-fg-subtle shrink-0"
          : "min-w-0 [overflow-wrap:anywhere]"
      }
    >
      {label}
    </Text>
    {/* A field's value is free text (an address can be long or span lines);
        an item's value is its price, which never wraps. */}
    <Text
      size="small"
      weight={strong ? "plus" : "regular"}
      className={clx(
        "text-right tabular-nums",
        muted
          ? "min-w-0 whitespace-pre-line [overflow-wrap:anywhere]"
          : "shrink-0 whitespace-nowrap",
      )}
    >
      {value}
    </Text>
  </div>
);

const DeliveredSwitch: FC<{ order: OrderGetResponseDto }> = ({ order }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const update = useUpdateOrder(workspaceSlug, order.id);
  const delivered = order.deliveryStatus === "DELIVERED";

  const toggle = async (checked: boolean) => {
    try {
      await update.mutateAsync({
        deliveryStatus: checked ? "DELIVERED" : "NOT_DELIVERED",
      });
    } catch (error) {
      toast.error(readApiError(error).message ?? t("orders.error"));
    }
  };

  return (
    <div className="shadow-elevation-card-rest bg-ui-bg-component flex items-center justify-between gap-x-3 rounded-lg px-3 py-2.5">
      <Label htmlFor="order-delivered" size="small" weight="plus">
        {t("orders.delivery.DELIVERED")}
      </Label>
      <Switch
        id="order-delivered"
        checked={delivered}
        disabled={update.isPending}
        onCheckedChange={toggle}
      />
    </div>
  );
};

const OrderFooter: FC<{ order: OrderGetResponseDto }> = ({ order }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const { handleSuccess } = useRouteModal();
  const { confirm, cancel, isGuess, isConfirming, isCancelling } =
    useOrderActions(order);

  const after = (action: () => Promise<boolean>) => async () => {
    if (await action()) handleSuccess();
  };

  return (
    <RouteDrawer.Footer>
      <div className="flex w-full items-center justify-between gap-x-2">
        <Button
          size="small"
          variant="secondary"
          onClick={after(cancel)}
          isLoading={isCancelling}
          disabled={isConfirming}
        >
          {isGuess
            ? t("orders.actions.notIt")
            : t("orders.actions.cancelOrder")}
        </Button>
        <div className="flex items-center gap-x-2">
          <Button size="small" variant="secondary" asChild>
            <Link to={`edit${location.search}`}>
              <PencilSquare />
              {t("orders.actions.edit")}
            </Link>
          </Button>
          {order.status === "PENDING" && (
            <Button
              size="small"
              onClick={after(confirm)}
              isLoading={isConfirming}
              disabled={isCancelling}
            >
              <CheckMini />
              {t("orders.actions.confirm")}
            </Button>
          )}
        </div>
      </div>
    </RouteDrawer.Footer>
  );
};
