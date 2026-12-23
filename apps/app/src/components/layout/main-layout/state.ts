import { atomWithStorage, createJSONStorage } from "jotai/utils";

type MarketingNew = { firstShownAt: number | null; visited: boolean };

/** When the sidebar first showed "Mới" on Tiếp thị, and whether the owner has
 * opened it since. Per browser, like the theme. */
export const marketingNewAtom = atomWithStorage<MarketingNew>(
  "ecbot:nav:marketing-new",
  { firstShownAt: null, visited: false },
  createJSONStorage<MarketingNew>(() => localStorage),
  { getOnInit: true },
);
