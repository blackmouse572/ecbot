import { clx } from "@medusajs/ui";
import { type PropsWithChildren } from "react";
import { SidebarRailContext } from "../sidebar";

type DesktopSidebarContainerProps = PropsWithChildren<{
  /** Icons only: folded by the topbar button, or by the page
   * (route `handle.railSidebar`). */
  rail?: boolean;
  /** Hidden by the topbar button, for a sidebar with no icon rail. */
  hidden?: boolean;
}>;

export const DesktopSidebarContainer = ({
  children,
  rail = false,
  hidden = false,
}: DesktopSidebarContainerProps) => {
  return (
    <div
      data-desktop-sidebar
      // `isolate`: the sidebar's own layers (its pinned header and footer)
      // stack inside it, never above a modal opened over the page.
      className={clx(
        "isolate hidden h-screen overflow-hidden border-r",
        !hidden && "lg:flex",
        // Folding slides the width and the nav swaps to icons at once; the
        // full nav keeps its own width, so the slide clips it, never wraps it.
        "ease-drawer transition-[width] duration-200 motion-reduce:transition-none",
        rail ? "w-14" : "w-[220px]",
      )}
    >
      <div
        className={clx("flex h-full shrink-0", rail ? "w-full" : "w-[219px]")}
      >
        <SidebarRailContext.Provider value={rail}>
          {children}
        </SidebarRailContext.Provider>
      </div>
    </div>
  );
};
