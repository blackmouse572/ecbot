import { useMe } from "@/hooks/api/users";
import { useCallback, useSyncExternalStore } from "react";
import { CHANGELOG } from "./constants";
import { readSeen, subscribeSeen, writeSeen } from "./seen-store";

/**
 * The entries and which of them the signed-in user hasn't seen. Before they
 * ever close the dialog, what shipped before their account existed counts as
 * seen, so a new account starts with nothing unread.
 */
export function useChangelog() {
  const { user } = useMe();
  const userId = user?.id;
  const seen = useSyncExternalStore(subscribeSeen, () =>
    userId ? readSeen(userId) : null,
  );
  const since = seen ?? user?.createdAt?.slice(0, 10);
  const unread = new Set(
    since
      ? CHANGELOG.filter((entry) => entry.date > since).map((entry) => entry.id)
      : [],
  );

  const markSeen = useCallback(() => {
    if (userId && CHANGELOG[0]) writeSeen(userId, CHANGELOG[0].date);
  }, [userId]);

  // Until the user loads, an empty `unread` does not mean nothing is new.
  return { entries: CHANGELOG, unread, markSeen, isReady: !!user };
}
