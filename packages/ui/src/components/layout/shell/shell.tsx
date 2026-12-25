import { clx } from "@medusajs/ui";
import { type ReactNode, useState } from "react";
import { Outlet, useMatches, useNavigation } from "react-router-dom";
import { useSidebar } from "../sidebar";
import { DesktopSidebarContainer } from "./desktop-sidebar-container";
import { Gutter } from "./gutter";
import {
  type MobileNavLabels,
  MobileSidebarContainer,
} from "./mobile-sidebar-container";
import { NavigationBar } from "./navigation-bar";
import { Topbar } from "./topbar";

export type ShellProps = {
  children: ReactNode;
  mobileNavLabels: MobileNavLabels;
  topbarActions?: ReactNode;
  /** Bottom tabs for phones. They replace the sidebar drawer, so the menu
   * button leaves the topbar, except on a route with `handle.hideTabBar`. */
  mobileTabBar?: ReactNode;
  /** The sidebar draws an icon rail (`useSidebarRail`): the topbar button
   * folds it to icons instead of hiding it. */
  foldsToRail?: boolean;
};

export const Shell = ({
  children,
  mobileNavLabels,
  topbarActions,
  mobileTabBar,
  foldsToRail = false,
}: ShellProps) => {
  const navigation = useNavigation();

  const loading = navigation.state === "loading";
  const matches = useMatches();
  const handles = matches.map(
    (match) =>
      match.handle as
        | { private?: boolean; hideTabBar?: boolean; railSidebar?: boolean }
        | undefined,
  );
  // A route with `handle: { private: true }` shows customer data: tag the
  // page (breadcrumbs included) so analytics tools can mask it.
  const isPrivate = handles.some((handle) => handle?.private);
  // A route with `handle: { hideTabBar: true }` (an open conversation) needs
  // the bottom of the screen; the topbar menu comes back so every other page
  // stays one tap away.
  const tabBar = handles.some((handle) => handle?.hideTabBar)
    ? undefined
    : mobileTabBar;
  // With `foldsToRail`, the topbar button folds the desktop sidebar to icons
  // on every page instead of hiding it; sidebars with no rail (settings) still
  // hide. A route with `handle: { railSidebar: true }` (Hội thoại, with its own
  // second column) folds it each time it opens; there the button opens it in
  // full until the user leaves.
  const { desktop } = useSidebar();
  const railRoute = handles.some((handle) => handle?.railSidebar);
  const [railOpen, setRailOpen] = useState(false);
  if (!railRoute && railOpen) setRailOpen(false);
  const rail = railRoute ? !railOpen : foldsToRail && !desktop;
  const hidden = !railRoute && !foldsToRail && !desktop;

  return (
    <div className="relative flex h-screen flex-col items-start overflow-hidden lg:flex-row">
      <NavigationBar loading={loading} />
      <div>
        <MobileSidebarContainer mobileNavLabels={mobileNavLabels}>
          {children}
        </MobileSidebarContainer>
        <DesktopSidebarContainer rail={rail} hidden={hidden}>
          {children}
        </DesktopSidebarContainer>
      </div>
      <div
        className={clx(
          "flex h-screen w-full flex-col overflow-auto",
          // Pages sized to the screen subtract it: h-[calc(...-var(--tab-bar-h,0px))].
          tabBar &&
            "max-lg:[--tab-bar-h:calc(3.75rem_+_env(safe-area-inset-bottom))]",
        )}
        data-private={isPrivate || undefined}
      >
        <Topbar
          topbarActions={topbarActions}
          mobileMenu={!tabBar}
          onDesktopToggle={
            railRoute ? () => setRailOpen((open) => !open) : undefined
          }
        />
        <main
          className={clx(
            "flex h-full w-full flex-col items-center overflow-y-auto transition-opacity delay-200 duration-200",
            {
              "opacity-25": loading,
            },
          )}
        >
          <Gutter>
            <Outlet />
          </Gutter>
        </main>
        {tabBar && (
          <div className="h-(--tab-bar-h) shrink-0 lg:hidden">{tabBar}</div>
        )}
      </div>
    </div>
  );
};
