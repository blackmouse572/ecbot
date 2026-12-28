export type McpAction = {
  name: string;
  description?: string;
  destructive?: boolean;
  inputSchema?: unknown;
};

/**
 * The actions an MCP server listed. The list comes from someone else's server,
 * so keep only what the screen can draw: a name, one of each, and text.
 */
export const readMcpActions = (raw: unknown): McpAction[] => {
  if (!Array.isArray(raw)) return [];
  const byName = new Map<string, McpAction>();
  for (const item of raw as Array<Partial<Record<keyof McpAction, unknown>>>) {
    const { name, description } = item ?? {};
    if (typeof name !== "string" || !name.trim() || byName.has(name)) continue;
    byName.set(name, {
      name,
      description: typeof description === "string" ? description : undefined,
      destructive: item.destructive === true,
      inputSchema: item.inputSchema,
    });
  }
  return [...byName.values()];
};
