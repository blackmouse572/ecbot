import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { seal } from "../src/bearer";
import { app } from "../src/index";

export const KEY = "11".repeat(32);

export function bearerFor(
  provider: string,
  credentials: Record<string, string>,
) {
  return seal({ provider, credentials }, KEY);
}

// A real MCP client talking to the worker through app.request, so tests run
// the actual protocol exchange.
export async function connect(path: string, bearer: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`http://commerce.test${path}`), {
      fetch: async (url, init) => app.request(url.toString(), init),
      requestInit: { headers: { authorization: `Bearer ${bearer}` } },
    }),
  );
  return client;
}

/** Calls a tool and returns its parsed JSON result, or throws its error text. */
export async function call(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
) {
  const result = await client.callTool({ name, arguments: args });
  const [block] = result.content as { type: string; text: string }[];
  if (result.isError) throw new Error(block.text);
  return JSON.parse(block.text);
}
