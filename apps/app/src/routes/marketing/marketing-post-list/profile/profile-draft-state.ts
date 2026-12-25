import { atomWithStorage } from "jotai/utils";
import { MARKETING_PROFILE_DRAFT_SEEN_KEY } from "../../constants";

/** "<workspace>:<finishedAt>" of the draft result the shop closed. */
export const profileDraftSeenAtom = atomWithStorage<string | null>(
  MARKETING_PROFILE_DRAFT_SEEN_KEY,
  null,
);
