import { type FC, type ReactNode, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { OVERLAY_ROUTE } from "@/components/guide/constants";
import { ChangelogDialog } from "./changelog-dialog";
import { ChangelogOpenContext } from "./changelog-open-context";
import { useChangelog } from "./use-changelog";

/** Opens the changelog by itself when something shipped since the user last
 * looked. Closing it, any way, marks everything as seen. `stacked` is a dialog
 * that opens over it (What's new steps back behind it), or alone when nothing
 * is new. `next` shows on a visit with neither. */
export const ChangelogMoment: FC<{ next?: ReactNode; stacked?: ReactNode }> = ({
  next,
  stacked,
}) => {
  const { unread, markSeen, isReady } = useChangelog();
  const [closed, setClosed] = useState(false);
  // The stacked dialog mounts one render after What's new, so it is the one
  // on top: it hides What's new from screen readers and holds focus, not the
  // other way round.
  const [settled, setSettled] = useState(false);
  useEffect(() => setSettled(true), []);
  const { pathname } = useLocation();

  // Wait for the builder or a form opened over the page to close.
  if (OVERLAY_ROUTE.test(pathname)) return null;
  const open = !closed && unread.size > 0;
  if (!open && !closed && !isReady) return null;

  return (
    <>
      {open && (
        <ChangelogDialog
          open
          pushedBack={settled && Boolean(stacked)}
          onClose={() => {
            markSeen();
            setClosed(true);
          }}
        />
      )}
      <ChangelogOpenContext.Provider value={open}>
        {settled && stacked}
      </ChangelogOpenContext.Provider>
      {!open && !closed && !stacked && next}
    </>
  );
};
