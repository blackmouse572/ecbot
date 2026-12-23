import {
  CogSixTooth,
  CursorArrowRays,
  House,
  MagnifyingGlass,
} from "@medusajs/icons";
import { Divider, Tooltip, clx } from "@medusajs/ui";
import type { WorkSpaceGetResponseDto } from "@repo/client";
import { useNavAccess, type INavItem } from "@repo/ui/layout";
import { useSetAtom } from "jotai";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes";
import {
  commandPaletteOpenAtom,
  commandPaletteShortcutLabel,
} from "../command-palette";
import { UserMenu } from "../user-menu";
import { WorkspaceSwitcher } from "../workspace-switcher";
import { useCoreRoutes } from "./use-core-routes";
import { useMarketingRoutes } from "./use-marketing-routes";
import { useSetupRoutes } from "./use-setup-routes";

type RailItem = Pick<INavItem, "label" | "to" | "icon" | "badge"> & {
  /** The sub-pages that light this icon up, since the rail hides them. */
  items?: { to: string }[];
  state?: { from: string };
};

const ITEM_CLASSES =
  "text-ui-fg-subtle transition-fg hover:bg-ui-bg-subtle-hover relative grid size-8 shrink-0 place-items-center rounded-md outline-none focus-visible:shadow-borders-focus";
const ACTIVE_ITEM_CLASSES =
  "bg-ui-bg-base shadow-elevation-card-rest text-ui-fg-base hover:bg-ui-bg-base";

const isOn = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(path + "/");

const RailLink: FC<{ item: RailItem }> = ({ item }) => {
  const { pathname } = useLocation();
  const active = [item, ...(item.items ?? [])].some(({ to }) =>
    isOn(pathname, to),
  );

  return (
    <Tooltip content={item.label} side="right">
      <Link
        to={item.to}
        state={item.state}
        aria-current={active ? "page" : undefined}
        className={clx(ITEM_CLASSES, active && ACTIVE_ITEM_CLASSES)}
      >
        {item.icon}
        <span className="sr-only">{item.label}</span>
        {item.badge && (
          // The badge's own tooltip would cover the label's.
          <span className="pointer-events-none absolute -right-1.5 -top-1.5">
            {item.badge}
          </span>
        )}
      </Link>
    </Tooltip>
  );
};

const RailGroup: FC<{ children: ReactNode }> = ({ children }) => (
  <div className="flex flex-col items-center gap-y-1 py-3">{children}</div>
);

const RailDivider = () => (
  <div className="w-8 shrink-0">
    <Divider variant="dashed" />
  </div>
);

/** The sidebar's links as icons, for pages that bring their own second
 * column (Hội thoại). */
export const RailNav = () => {
  const { t } = useTranslation();
  const can = useNavAccess();
  const { workspaceSlug } = useWorkspaceParams();
  const { pathname } = useLocation();
  const setPaletteOpen = useSetAtom(commandPaletteOpenAtom);
  const allowed = (route: Omit<INavItem, "pathname">) =>
    !route.ability || can(route.ability);

  const daily = [...useCoreRoutes(), ...useMarketingRoutes()].filter(allowed);
  const setup = useSetupRoutes().filter(allowed);
  const utility: RailItem[] = [
    {
      label: t("app.nav.activity.header"),
      to: `/${workspaceSlug}/${ROUTES.Activities}`,
      icon: <CursorArrowRays />,
      state: { from: pathname },
    },
    {
      label: t("app.nav.main.storeSettings"),
      to: `/${workspaceSlug}/${ROUTES.Settings}`,
      icon: <CogSixTooth />,
      state: { from: pathname },
    },
  ];
  const searchLabel = t("app.search.label");

  return (
    // Padded scroller, so the active item's shadow is not clipped.
    <nav className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-3">
      <RailGroup>
        <Tooltip
          content={`${searchLabel} ${commandPaletteShortcutLabel()}`}
          side="right"
        >
          <button
            type="button"
            aria-label={searchLabel}
            onClick={() => setPaletteOpen(true)}
            className={ITEM_CLASSES}
          >
            <MagnifyingGlass />
          </button>
        </Tooltip>
        <RailLink
          item={{
            label: t("dashboard.title"),
            to: `/${workspaceSlug}/dashboard`,
            icon: <House />,
          }}
        />
        {daily.map((route) => (
          <RailLink key={route.to} item={route} />
        ))}
      </RailGroup>
      {setup.length > 0 && (
        <>
          <RailDivider />
          <RailGroup>
            {setup.map((route) => (
              <RailLink key={route.to} item={route} />
            ))}
          </RailGroup>
        </>
      )}
      <div className="flex-1" />
      <RailGroup>
        {utility.map((item) => (
          <RailLink key={item.to} item={item} />
        ))}
      </RailGroup>
    </nav>
  );
};

type MainRailProps = {
  workspaces: WorkSpaceGetResponseDto[];
  currentWorkspace: WorkSpaceGetResponseDto;
};

/** The folded main sidebar: workspace, the pages as icons, the user. */
export const MainRail: FC<MainRailProps> = ({
  workspaces,
  currentWorkspace,
}) => (
  <aside className="flex min-h-0 flex-1 flex-col items-center">
    <WorkspaceSwitcher
      compact
      workspace={currentWorkspace}
      workspaces={workspaces}
    />
    <RailDivider />
    <RailNav />
    <RailDivider />
    <UserMenu compact />
  </aside>
);
