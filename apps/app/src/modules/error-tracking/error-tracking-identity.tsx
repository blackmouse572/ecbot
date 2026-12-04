import { useMe } from "@/hooks/api";
import { useEffect, type FC } from "react";
import { identifyForErrorTracking } from "./error-tracking";

/**
 * Tells Sentry who is signed in, so a bug report or an error links back to
 * them. Shares the profile query the rest of the app already makes.
 */
export const ErrorTrackingIdentity: FC = () => {
  const { user } = useMe();
  const id = user?.id;
  const email = user?.email;
  const name = user?.name;

  useEffect(() => {
    void identifyForErrorTracking(id ? { id, email, name } : undefined);
    // Sign-out unmounts this (ProtectedRoute redirects), so clear the user
    // here or errors on /login would still carry the last account.
    return () => void identifyForErrorTracking(undefined);
  }, [id, email, name]);

  return null;
};
