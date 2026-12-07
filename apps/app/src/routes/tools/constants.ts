export const TOOL_STATUS_COLOR: Record<
  string,
  "green" | "orange" | "red" | "grey"
> = {
  ACTIVE: "green",
  NEEDS_REAUTH: "orange",
  EXPIRED: "orange",
  REVOKED: "red",
};

export const TOOL_CONSTANTS = {
  PAGE_SIZE: 20,
  /** Runs per page on a tool's own page. */
  RUNS_PAGE_SIZE: 10,
} as const;

export const TOOL_QUERY_PARAMS = [
  "page",
  "perPage",
  "search",
  "order",
  "kind",
  "status",
  "mcpProvider",
  "sourceToolkit",
] as const;

/** What the API uses for an HTTP tool that leaves these unset. */
export const HTTP_TOOL_DEFAULTS = { timeoutMs: 10_000, maxRetries: 1 } as const;

/** Run statuses as StatusBadge colours and labels under tools.test.result. */
export const TOOL_RUN_STATUS = {
  SUCCESS: { color: "green", label: "success" },
  ERROR: { color: "red", label: "error" },
  TIMEOUT: { color: "orange", label: "timeout" },
} as const;
