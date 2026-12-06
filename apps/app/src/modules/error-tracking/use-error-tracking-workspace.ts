import { useEffect } from "react";
import { tagWorkspaceForErrorTracking } from "./error-tracking";

/** Tags bug reports and errors with the workspace the user is in. */
export function useErrorTrackingWorkspace(slug: string | undefined): void {
  useEffect(() => {
    void tagWorkspaceForErrorTracking(slug);
  }, [slug]);
}
