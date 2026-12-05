import { MCP_SERVER_URL } from "@/routes/settings/client-credentials/constants";

/**
 * Where "Cho phép" and "Huỷ" send the browser back to: the MCP server that
 * started the sign-in. Taken from config, never from the link, so a crafted
 * link cannot send the one-time code anywhere else.
 */
export const MCP_ORIGIN = new URL(
  import.meta.env.VITE_MCP_URL || MCP_SERVER_URL,
).origin;

export const mcpCompleteUrl = (params: Record<string, string>) =>
  `${MCP_ORIGIN}/authorize/complete?${new URLSearchParams(params)}`;
