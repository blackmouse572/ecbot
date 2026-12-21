/**
 * Query param a create page reads to know it was opened from an agent's
 * detail page: the new item is attached to that agent and the user is sent
 * back there once it is created.
 */
export const ORIGIN_AGENT_PARAM = "agent";

/** Appends the originating agent to a create-page path. */
export const withOriginAgent = (path: string, agentId: string) =>
  `${path}?${new URLSearchParams({ [ORIGIN_AGENT_PARAM]: agentId })}`;

const INSTALL_AGENT_KEY = "composio-install-agent";

/** Keeps the agent a marketplace install was opened from across the
 * provider's sign-in redirect, so the callback can turn the tool on there. */
export const rememberInstallAgent = (agentId: string | undefined) => {
  if (agentId) sessionStorage.setItem(INSTALL_AGENT_KEY, agentId);
  else sessionStorage.removeItem(INSTALL_AGENT_KEY);
};

/** The agent remembered by `rememberInstallAgent`. */
export const installAgent = (): string | undefined =>
  sessionStorage.getItem(INSTALL_AGENT_KEY) ?? undefined;

/**
 * Query param a create page reads to send the user back to a page outside
 * the workspace (sign-up's order screen) once the item is made. Only paths
 * inside the app count.
 */
export const RETURN_TO_PARAM = "returnTo";

/**
 * The path, when `value` resolves inside this app's origin. Browsers read
 * `\\` like `/`, so `/\\evil.example` is protocol-relative: comparing the
 * resolved origin catches it along with `//host` and full URLs.
 */
export const safeReturnTo = (value: string | null): string | undefined => {
  if (!value?.startsWith("/")) return undefined;

  const { origin } = window.location;
  const url = new URL(value, origin);

  return url.origin === origin
    ? `${url.pathname}${url.search}${url.hash}`
    : undefined;
};

/** Where a marketplace install goes after the provider's sign-in redirect. */
export const COMPOSIO_RETURN_TO_KEY = "composio-return-to";

/**
 * Keeps (or forgets) where to go after the provider's sign-in, so a value
 * left by an abandoned install never redirects a later one.
 */
export const rememberReturnTo = (returnTo: string | undefined) => {
  if (returnTo) sessionStorage.setItem(COMPOSIO_RETURN_TO_KEY, returnTo);
  else sessionStorage.removeItem(COMPOSIO_RETURN_TO_KEY);
};
