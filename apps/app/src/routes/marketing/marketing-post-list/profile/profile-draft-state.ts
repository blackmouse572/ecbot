import { atomWithStorage } from "jotai/utils";

/** "<workspace>:<finishedAt>" of the draft result the shop closed. */
export const profileDraftSeenAtom = atomWithStorage<string | null>(
  "ecbot:marketing-profile-draft-seen",
  null,
);
