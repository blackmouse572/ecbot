import { clx } from "@medusajs/ui";
import { type PropsWithChildren } from "react";
import { SidebarRailContext } from "../sidebar";

type DesktopSidebarContainerProps = PropsWithChildren<{
  /** Icons only: folded by the topbar button, or by the page
   * (route `handle.railSidebar`). */
  rail?: boolean;
}>;

export const DesktopSidebarContainer = ({
  children,
  rail = false,
}: DesktopSidebarContainerProps) => {
  return (
    <div
      data-desktop-sidebar
      // `isolate`: the sidebar's own layers (its pinned header and footer)
      // stack inside it, never above a modal opened over the page.
      className={clx(
        "isolate hidden h-screen overflow-hidden border-r lg:flex",
        // Folding slides the width; the nav swaps to icons at once.
        "ease-drawer transition-[width] duration-200 motion-reduce:transition-none",
        rail ? "w-14" : "w-[220px]",
      )}
    >
      <SidebarRailContext.Provider value={rail}>
        {children}
      </SidebarRailContext.Provider>
    </div>
  );
};
