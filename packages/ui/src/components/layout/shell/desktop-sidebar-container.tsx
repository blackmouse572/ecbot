import { clx } from "@medusajs/ui";
import { type PropsWithChildren } from "react";
import { SidebarRailContext, useSidebar } from "../sidebar";

type DesktopSidebarContainerProps = PropsWithChildren<{
  /** The page folds the sidebar (route `handle.railSidebar`): it shows even
   * when hidden elsewhere. */
  railRoute?: boolean;
  /** Icons only, until the topbar button opens it in full. */
  rail?: boolean;
}>;

export const DesktopSidebarContainer = ({
  children,
  railRoute = false,
  rail = false,
}: DesktopSidebarContainerProps) => {
  const { desktop } = useSidebar();

  return (
    <div
      data-desktop-sidebar
      // `isolate`: the sidebar's own layers (its pinned header and footer)
      // stack inside it, never above a modal opened over the page.
      className={clx(
        "isolate hidden h-screen border-r",
        rail ? "w-14" : "w-[220px]",
        { "lg:flex": desktop || railRoute },
      )}
    >
      <SidebarRailContext.Provider value={rail}>
        {children}
      </SidebarRailContext.Provider>
    </div>
  );
};
