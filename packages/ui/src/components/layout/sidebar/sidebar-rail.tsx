import { createContext, useContext } from "react";

/** True inside the desktop sidebar while the page folds it to icons
 * (route `handle.railSidebar`). The phone drawer never folds. */
export const SidebarRailContext = createContext(false);

/** Whether this sidebar copy shows icons only. */
export const useSidebarRail = () => useContext(SidebarRailContext);
