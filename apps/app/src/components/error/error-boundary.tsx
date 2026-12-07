import { readApiError } from "@/libs/api-error";
import { Navigate, useLocation, useRouteError } from "react-router-dom";
import { RouteErrorView } from "./route-error-view";

/** A route's error: sign-in again on 401, otherwise the error view. */
export const ErrorBoundary = () => {
  const error = useRouteError();
  const location = useLocation();

  /**
   * Log error in development mode.
   *
   * react-router-dom will sometimes swallow the error,
   * so this ensures that we always log it.
   */
  if (import.meta.env.NODE_ENV !== "production" && error) {
    console.error(error);
  }

  // A router response (a thrown 404) carries status; an API call failure
  // carries it on its response, with the API's own code in the body.
  const api = readApiError(error);
  const status =
    api.status ??
    (typeof (error as { status?: unknown } | null)?.status === "number"
      ? (error as { status: number }).status
      : undefined);

  if (status === 401) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <RouteErrorView status={status} code={api.code} />;
};
