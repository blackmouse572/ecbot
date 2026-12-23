import { CogSixTooth, CursorArrowRays } from "@medusajs/icons";
import { Container, Heading } from "@medusajs/ui";
import { SingleColumnPage, useNavAccess, type INavItem } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";

import { MOBILE_TAB_ROUTES } from "@/components/layout/main-layout/constants";
import { useCoreRoutes } from "@/components/layout/main-layout/use-core-routes";
import { useMarketingRoutes } from "@/components/layout/main-layout/use-marketing-routes";
import { useSetupRoutes } from "@/components/layout/main-layout/use-setup-routes";
import { UserMenu } from "@/components/layout/user-menu";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import { useWorkspace, useWorkspaceList } from "@/hooks/api/workspace";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { GettingStartedNav } from "@/routes/dashboard/components/getting-started-nav/getting-started-nav";
import { ROUTES } from "../constants";
import { MoreGroup, type Group, type Row } from "./more-group";

/**
 * Thêm, the phone's fourth tab: every page the other tabs leave out, from the
 * same lists as the sidebar. A tab's own sub-pages (Nhắc hẹn, Nhãn khách
 * hàng) are listed under their tab's name, since the tab bar has no room.
 */
export const MorePage = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { workspaceSlug } = useWorkspaceParams();
  const { workspace } = useWorkspace();
  const { workspaces } = useWorkspaceList();
  const can = useNavAccess();
  const coreRoutes = useCoreRoutes();
  const marketingRoutes = useMarketingRoutes();
  const setupRoutes = useSetupRoutes();

  const base = `/${workspaceSlug}`;
  type Route = Omit<INavItem, "pathname">;
  const allowed = <T extends { ability?: INavItem["ability"] }>(items: T[]) =>
    items.filter((item) => !item.ability || can(item.ability));
  const isTab = (route: Route) =>
    MOBILE_TAB_ROUTES.some((tab) => route.to === `${base}/${tab}`);
  const subRows = (route: Route): Row[] =>
    allowed(route.items ?? []).map((item) => ({ ...item, nested: true }));
  const rowsOf = (routes: Route[]): Row[] =>
    allowed(routes).flatMap((route) => [route, ...subRows(route)]);

  const groups: Group[] = [
    {
      rows: rowsOf([
        ...coreRoutes.filter((route) => !isTab(route)),
        ...marketingRoutes,
      ]),
    },
    ...allowed(coreRoutes.filter(isTab)).map((route) => ({
      label: route.label,
      rows: subRows(route).map((row) => ({ ...row, nested: false })),
    })),
    { label: t("app.nav.setup"), rows: rowsOf(setupRoutes) },
    {
      rows: [
        {
          label: t("app.nav.activity.header"),
          to: `${base}/${ROUTES.Activities}`,
          icon: <CursorArrowRays />,
        },
        {
          label: t("app.nav.main.storeSettings"),
          to: `${base}/${ROUTES.Settings}`,
          icon: <CogSixTooth />,
        },
      ],
    },
  ].filter((group) => group.rows.length > 0);

  return (
    <SingleColumnPage>
      <Helmet>
        <title>{t("app.nav.more")} - Ecbot</title>
      </Helmet>
      <Heading level="h1">{t("app.nav.more")}</Heading>
      {workspace && (
        <Container className="p-0">
          <WorkspaceSwitcher workspace={workspace} workspaces={workspaces} />
        </Container>
      )}
      {/* Cancels the checklist's sidebar padding, so it lines up with the
          cards. */}
      <div className="-mx-3 -my-2 empty:hidden">
        <GettingStartedNav />
      </div>
      {groups.map((group, index) => (
        <MoreGroup key={group.label ?? index} group={group} from={pathname} />
      ))}
      <Container className="p-0">
        <UserMenu />
      </Container>
    </SingleColumnPage>
  );
};
