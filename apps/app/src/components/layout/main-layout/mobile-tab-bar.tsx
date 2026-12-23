import { BarsThree, House } from "@medusajs/icons";
import { Text, clx } from "@medusajs/ui";
import { useNavAccess } from "@repo/ui/layout";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useMatches } from "react-router-dom";

import { useNavCounts } from "@/hooks/api/nav-counts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes";
import { MOBILE_TAB_ROUTES } from "./constants";
import { useCoreRoutes } from "./use-core-routes";

type Tab = {
  label: string;
  to: string;
  icon: ReactNode;
  badge?: ReactNode;
  /** The pages that light this tab: its own and its sub-pages. */
  paths: string[];
};

const under = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(path + "/");

/** The phone's bottom tabs, in place of the sidebar drawer: Hôm nay, Hội
 * thoại, Khách hàng, and Thêm for every other page. */
export const MobileTabBar = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { workspaceSlug } = useWorkspaceParams();
  const can = useNavAccess();
  const coreRoutes = useCoreRoutes();
  const { accountsNeedingAttention } = useNavCounts();
  // An open conversation needs the bottom of the screen for its composer.
  const hidden = useMatches().some(
    (match) =>
      (match.handle as { hideTabBar?: boolean } | undefined)?.hideTabBar,
  );
  if (hidden) return null;

  const base = `/${workspaceSlug}`;
  const today = `${base}/${ROUTES.Dashboard}`;
  const tabs: Tab[] = [
    {
      label: t("dashboard.title"),
      to: today,
      icon: <House />,
      paths: [today],
    },
    ...coreRoutes
      .filter(
        (route) =>
          MOBILE_TAB_ROUTES.some((tab) => route.to === `${base}/${tab}`) &&
          (!route.ability || can(route.ability)),
      )
      .map((route) => ({
        label: route.label,
        to: route.to,
        icon: route.icon,
        badge: route.badge,
        paths: [
          route.to,
          ...(route.items ?? [])
            .filter((item) => !item.ability || can(item.ability))
            .map((item) => item.to),
        ],
      })),
  ];
  const onTab = tabs.some((tab) =>
    tab.paths.some((path) => under(pathname, path)),
  );
  const more: Tab = {
    label: t("app.nav.more"),
    to: `${base}/${ROUTES.More}`,
    icon: <BarsThree />,
    // A failing channel is on Thêm, under Kênh.
    badge: accountsNeedingAttention > 0 && (
      <span
        role="img"
        aria-label={t("app.nav.badges.accounts")}
        className="bg-ui-tag-red-icon size-2 rounded-full"
      />
    ),
    paths: [],
  };

  return (
    <nav
      aria-label={t("app.nav.accessibility.title")}
      data-tab-bar
      className="bg-ui-bg-base grid grid-cols-4 border-t pb-[env(safe-area-inset-bottom)]"
    >
      {[...tabs, more].map((tab) => {
        const active =
          tab === more
            ? !onTab
            : tab.paths.some((path) => under(pathname, path));
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={active ? "page" : undefined}
            className={clx(
              "transition-fg flex flex-col items-center gap-y-0.5 pb-1.5 pt-2 outline-none",
              "focus-visible:shadow-borders-focus",
              active ? "text-ui-fg-base" : "text-ui-fg-muted",
            )}
          >
            <span className="relative flex size-6 items-center justify-center">
              {tab.icon}
              {tab.badge && (
                <span className="absolute -right-2.5 -top-1 flex">
                  {tab.badge}
                </span>
              )}
            </span>
            <Text size="xsmall" leading="compact" weight="plus">
              {tab.label}
            </Text>
          </Link>
        );
      })}
    </nav>
  );
};
