import { atomWithStorage } from "jotai/utils";
import { MARKETING_OCCASIONS_RAIL_KEY } from "../../constants";

/** Dịp sắp tới beside the calendar: open until the shop closes it. */
export const occasionsRailAtom = atomWithStorage<boolean>(
  MARKETING_OCCASIONS_RAIL_KEY,
  true,
);
