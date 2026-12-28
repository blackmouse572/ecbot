import { createContext } from "react";

/** True while What's new is open underneath: a dialog stacked over it skips
 * its own overlay, so the page doesn't darken twice. */
export const ChangelogOpenContext = createContext(false);
