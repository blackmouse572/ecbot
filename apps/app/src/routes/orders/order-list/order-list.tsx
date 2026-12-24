import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { navCountsQueryOptions } from "@/hooks/api/nav-counts";
import { useOrderSettings } from "@/hooks/api/orders";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpTray, Plus } from "@medusajs/icons";
import { useAbility } from "@repo/auth";
import { Badge, Button, Container, Heading, Tabs } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import { useQueryParams } from "@repo/ui/hooks";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { ROUTES } from "@/routes/constants";
import { ORDER_QUERY_PARAMS, ORDER_TABS } from "../constants";
import { ClosedOrders } from "./closed-orders";
import { PendingOrders } from "./pending-orders";

type Tab = (typeof ORDER_TABS)[number];

const isTab = (value: string): value is Tab =>
  (ORDER_TABS as readonly string[]).includes(value);

/**
 * Đơn hàng: Chờ chốt (orders waiting for the shop) and Đã chốt (closed
 * orders, today first). Opens on Chờ chốt while something waits there.
 */
export const OrderList = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = useQueryParams(ORDER_QUERY_PARAMS);
  const { workspaceSlug } = useWorkspaceParams();
  const counts = useQuery(navCountsQueryOptions(workspaceSlug));
  const canCreate = useAbility().can("create", "ORDER");
  const pendingOrders = counts.data?.pendingOrders ?? 0;
  const { enabled } = useOrderSettings(workspaceSlug);
  const isPhone = useMediaQuery(PHONE_QUERY);

  // "Quản lý đơn hàng trong Ecbot" off hides the page, old links included.
  if (!enabled) {
    return (
      <Navigate to={`/${workspaceSlug}/${ROUTES.ProductGroups}`} replace />
    );
  }

  // A notification links to `?order=<id>`: open that order's drawer.
  const linked = searchParams.get("order");
  if (linked) {
    return <Navigate to={linked} replace />;
  }

  // Without a tab in the link, wait for the count rather than load the
  // wrong tab first; a failed count falls back to Đã chốt.
  const tab: Tab | null =
    raw.tab && isTab(raw.tab)
      ? raw.tab
      : counts.isPending
        ? null
        : pendingOrders > 0
          ? "pending"
          : "closed";

  // Filters belong to one tab, so switching starts the other one clean.
  const changeTab = (value: string) => {
    if (isTab(value)) setSearchParams({ tab: value });
  };

  return (
    <div className="flex flex-col gap-y-3">
      <Helmet>
        <title>{t("orders.title")} - Ecbot</title>
      </Helmet>
      <Container className="divide-y p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <Heading level="h1">{t("orders.title")}</Heading>
          {canCreate && (
            <div className="flex items-center gap-x-2">
              {!isPhone && (
                <Button size="small" variant="secondary" asChild>
                  <Link to={`import${location.search}`}>
                    <ArrowUpTray />
                    {t("orders.importFile")}
                  </Link>
                </Button>
              )}
              <Button size="small" asChild>
                <Link to={`create${location.search}`}>
                  <Plus />
                  {t("orders.create")}
                </Link>
              </Button>
              {/* On a phone the second action waits in ⋯. */}
              {isPhone && (
                <ActionMenu
                  groups={[
                    {
                      actions: [
                        {
                          icon: <ArrowUpTray />,
                          label: t("orders.importFile"),
                          to: `import${location.search}`,
                        },
                      ],
                    },
                  ]}
                />
              )}
            </div>
          )}
        </div>
        <Tabs value={tab ?? ""} onValueChange={changeTab} className="px-6 py-2">
          <Tabs.List>
            {ORDER_TABS.map((option) => (
              <Tabs.Trigger key={option} value={option}>
                {t(`orders.tabs.${option}`)}
                {option === "pending" && pendingOrders > 0 && (
                  <Badge size="2xsmall" color="orange" className="ml-1.5">
                    {pendingOrders}
                  </Badge>
                )}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs>
        {tab === "pending" && <PendingOrders search={location.search} />}
        {tab === "closed" && (
          <ClosedOrders query={raw} search={location.search} />
        )}
      </Container>
      <Outlet />
    </div>
  );
};
