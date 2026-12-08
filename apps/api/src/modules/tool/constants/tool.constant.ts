/** Auth an MCP server can receive: a bearer token or an API key. */
export const MCP_AUTH_TYPES: string[] = ['bearer', 'api_key', 'none'];

/** Where an MCP API key goes: a request header or the server URL's query. */
export const MCP_AUTH_PLACEMENTS: string[] = ['header', 'query'];

/** How long a connection test or discovery may take before it gives up. */
export const MCP_DISCOVERY_TIMEOUT_MS = 15_000;

/** The window the admin invocation stats cover. */
export const TOOL_INVOCATION_STATS_DAYS = 30;

/** The window a tool's own page counts its runs over ("7 ngày: 41 lần"). */
export const TOOL_ACTIVITY_DAYS = 7;
