/** Where a tool comes from, as the workspace list filters it. */
export enum ENUM_TOOL_SOURCE_FILTER {
    /** Installed from the app store (Composio, or Ecbot's own). */
    READY = 'READY',
    /** Set up by a developer: an HTTP call or their own MCP server. */
    CUSTOM = 'CUSTOM',
}
