import { describe, expect, it } from "vitest";
import { MCP_AUTH_PLACEMENTS, createMcpToolSchema } from "./mcp-tool-schema";

const base = {
  name: "Search",
  description: "Searches the web",
  serverUrl: "https://mcp.example.com/mcp",
  credential: "secret",
};

describe("createMcpToolSchema auth placement", () => {
  it("offers the API key as a header or a query parameter", () => {
    expect(MCP_AUTH_PLACEMENTS).toEqual(["header", "query"]);
  });

  it("accepts an API key sent as a query parameter", () => {
    const result = createMcpToolSchema.safeParse({
      ...base,
      auth: { type: "api_key", placement: "query", paramName: "key" },
    });

    expect(result.success).toBe(true);
  });
});
