import { type FC, useState } from "react";
import { useLocation } from "react-router-dom";
import { OVERLAY_ROUTE } from "@/components/guide/constants";
import { ChangelogDialog } from "./changelog-dialog";
import { useChangelog } from "./use-changelog";

/** Opens the changelog by itself when something shipped since the user last
 * looked. Closing it, any way, marks everything as seen. */
export const ChangelogMoment: FC = () => {
  const { unread, markSeen } = useChangelog();
  const [closed, setClosed] = useState(false);
  const { pathname } = useLocation();

  // Wait for the builder or a form opened over the page to close.
  if (closed || unread.size === 0 || OVERLAY_ROUTE.test(pathname)) return null;

  return (
    <ChangelogDialog
      open
      onClose={() => {
        markSeen();
        setClosed(true);
      }}
    />
  );
};
