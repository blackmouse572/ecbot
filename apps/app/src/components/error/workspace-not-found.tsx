import { RouteErrorView } from "./route-error-view";

/** An unknown path inside a workspace: a 404 that keeps the shell. */
export const WorkspaceNotFound = () => <RouteErrorView status={404} />;
