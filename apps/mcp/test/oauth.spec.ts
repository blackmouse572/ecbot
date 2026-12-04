import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@repo/client");

import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import {
  chatbotClientControllerFindAllV1,
  clientCredentialClientControllerMeV1,
  clientCredentialMcpPublicControllerRedeemV1,
} from "@repo/client";
import { ActiveWorkspace } from "../src/active-workspace";
import worker from "../src/index";

// Signing an assistant in with OAuth, end to end against the worker's real
// fetch handler: discovery, client registration, the hand-off to the app's
// consent page and back, the token exchange, then MCP calls on the token.

const redeem = vi.mocked(clientCredentialMcpPublicControllerRedeemV1);
const me = vi.mocked(clientCredentialClientControllerMeV1);
const findAll = vi.mocked(chatbotClientControllerFindAllV1);

function memoryKv() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string, type?: unknown) {
      const value = store.get(key);
      if (value === undefined) return null;
      const json =
        type === "json" || (type as { type?: string })?.type === "json";
      return json ? JSON.parse(value) : value;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
    async list({ prefix = "" }: { prefix?: string } = {}) {
      const keys = [...store.keys()]
        .filter((k) => k.startsWith(prefix))
        .map((name) => ({ name }));
      return { keys, list_complete: true, cursor: "" };
    },
  };
}

// One ActiveWorkspace object per grant, as the Durable Object namespace
// gives (strongly consistent, unlike KV).
function memoryDurableObjects() {
  const objects = new Map<string, ActiveWorkspace>();
  const saved = new Map<string, unknown>();
  return {
    saved,
    idFromName: (name: string) => name,
    get(name: string) {
      if (!objects.has(name)) {
        const storage = {
          get: async (key: string) => saved.get(`${name}/${key}`),
          put: async (key: string, value: unknown) =>
            void saved.set(`${name}/${key}`, value),
          setAlarm: async () => {},
          deleteAll: async () => saved.clear(),
        };
        objects.set(
          name,
          new ActiveWorkspace({ storage } as never, {} as never),
        );
      }
      return objects.get(name)!;
    },
  };
}

let kv: ReturnType<typeof memoryKv>;
let active: ReturnType<typeof memoryDurableObjects>;
const call = async (input: string, init?: RequestInit) =>
  worker.fetch(
    new Request(new URL(input, "https://mcp.test"), init),
    { OAUTH_KV: kv, ACTIVE_WORKSPACE: active } as never,
    { waitUntil() {}, passThroughOnException() {} } as never,
  );

async function pkce() {
  const verifier = "v".repeat(64);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return { verifier, challenge };
}

const WORKSPACES = [
  { id: "shop", name: "Lumi Shop", slug: "lumi-shop", apiKey: "shop-key:s1" },
  { id: "spa", name: "Lumi Spa", slug: "lumi-spa", apiKey: "spa-key:s2" },
];

// Registers a client and opens the consent hand-off in a browser (cookie).
async function begin() {
  const registered = await call("/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "Claude Code",
      redirect_uris: ["http://localhost:4321/callback"],
      token_endpoint_auth_method: "none",
    }),
  });
  const { client_id } = (await registered.json()) as { client_id: string };
  const { verifier, challenge } = await pkce();

  const authorize = await call(
    `/authorize?${new URLSearchParams({
      response_type: "code",
      client_id,
      redirect_uri: "http://localhost:4321/callback",
      state: "st",
      code_challenge: challenge,
      code_challenge_method: "S256",
      resource: "https://mcp.test/mcp",
    })}`,
  );
  expect(authorize.status).toBe(302);
  const consentPage = new URL(authorize.headers.get("Location")!);
  const cookie = authorize.headers.get("Set-Cookie")!.split(";")[0];
  const handle = consentPage.searchParams.get("handle")!;
  return { client_id, verifier, consentPage, cookie, handle };
}

// Signs in through the consent hand-off and returns an access token.
async function signIn() {
  const { client_id, verifier, consentPage, cookie, handle } = await begin();
  redeem.mockResolvedValue({
    data: { data: { userId: "user-1", workspaces: WORKSPACES } },
  } as never);
  const complete = await call(
    `/authorize/complete?handle=${encodeURIComponent(handle)}&code=one-time`,
    { headers: { Cookie: cookie } },
  );
  expect(complete.status).toBe(302);
  const back = new URL(complete.headers.get("Location")!);

  const token = await call("/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: back.searchParams.get("code")!,
      redirect_uri: "http://localhost:4321/callback",
      client_id,
      code_verifier: verifier,
      resource: "https://mcp.test/mcp",
    }),
  });
  const body = (await token.json()) as {
    access_token: string;
    refresh_token?: string;
  };
  return { consentPage, back, body, handle };
}

async function connect(token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("https://mcp.test/mcp"), {
      fetch: (url, init) => call(url.toString(), init),
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

beforeEach(() => {
  kv = memoryKv();
  active = memoryDurableObjects();
  vi.resetAllMocks();
});

describe("OAuth sign-in", () => {
  it("answers a request with no credential with a challenge naming the resource metadata", async () => {
    const res = await call("/mcp", { method: "POST" });

    expect(res.status).toBe(401);
    expect(res.headers.get("WWW-Authenticate")).toContain(
      "/.well-known/oauth-protected-resource",
    );
  });

  it("sends the browser to the app's consent page with the client's name", async () => {
    const { consentPage, back, body, handle } = await signIn();

    expect(consentPage.origin + consentPage.pathname).toBe(
      "https://app.test/mcp/connect",
    );
    expect(consentPage.searchParams.get("client")).toBe("Claude Code");
    expect(consentPage.searchParams.get("local")).toBe("1");
    expect(redeem).toHaveBeenCalledWith(
      expect.objectContaining({ body: { code: "one-time", handle } }),
    );
    expect(back.searchParams.get("state")).toBe("st");
    expect(body.access_token.split(":")).toHaveLength(3);
    expect(body.refresh_token).toBeTruthy();
  });

  it("asks to try again, not to reconnect, when Ecbot can't redeem right now", async () => {
    const { cookie, handle } = await begin();
    redeem.mockResolvedValue({
      data: undefined,
      response: new Response(null, { status: 429 }),
    } as never);

    const res = await call(
      `/authorize/complete?handle=${encodeURIComponent(handle)}&code=one-time`,
      { headers: { Cookie: cookie } },
    );

    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Try again in a minute");
  });

  it("refuses to finish in a browser that did not start the sign-in", async () => {
    const authorize = await signIn();
    const res = await call(
      `/authorize/complete?handle=${authorize.handle}&code=x`,
    );

    expect(res.status).toBe(400);
  });

  it("returns access_denied to the client when the user cancels", async () => {
    const registered = await call("/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        redirect_uris: ["http://localhost:4321/callback"],
        token_endpoint_auth_method: "none",
      }),
    });
    const { client_id } = (await registered.json()) as { client_id: string };
    const { challenge } = await pkce();
    const authorize = await call(
      `/authorize?${new URLSearchParams({
        response_type: "code",
        client_id,
        redirect_uri: "http://localhost:4321/callback",
        state: "st",
        code_challenge: challenge,
        code_challenge_method: "S256",
      })}`,
    );
    const handle = new URL(authorize.headers.get("Location")!).searchParams.get(
      "handle",
    )!;
    const cookie = authorize.headers.get("Set-Cookie")!.split(";")[0];

    const res = await call(
      `/authorize/complete?handle=${encodeURIComponent(handle)}&denied=1`,
      { headers: { Cookie: cookie } },
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toContain("error=access_denied");
    expect(redeem).not.toHaveBeenCalled();
  });

  it("works in the first ticked workspace and switches on request", async () => {
    const { body } = await signIn();
    me.mockResolvedValue({
      data: {
        data: { permissions: [{ subject: "CHATBOT", action: ["read"] }] },
      },
    } as never);
    findAll.mockResolvedValue({
      data: { data: [], _metadata: { pagination: {} } },
    } as never);
    const client = await connect(body.access_token);

    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(
      expect.arrayContaining([
        "list_workspaces",
        "switch_workspace",
        "list_chatbots",
      ]),
    );
    expect(me.mock.calls.map(([o]) => o?.auth)).toEqual([
      "shop-key:s1",
      "spa-key:s2",
    ]);

    await client.callTool({ name: "list_chatbots", arguments: {} });
    expect(findAll.mock.calls.at(-1)?.[0]?.auth).toBe("shop-key:s1");

    await client.callTool({
      name: "switch_workspace",
      arguments: { workspaceId: "spa" },
    });
    await client.callTool({ name: "list_chatbots", arguments: {} });
    expect(findAll.mock.calls.at(-1)?.[0]?.auth).toBe("spa-key:s2");
    expect([...kv.store.keys()].some((k) => k.startsWith("mcp-active:"))).toBe(
      false,
    );
  });

  it("refuses to switch to a workspace the sign-in did not include", async () => {
    const { body } = await signIn();
    me.mockResolvedValue({ data: { data: { permissions: [] } } } as never);
    const client = await connect(body.access_token);

    const result = await client.callTool({
      name: "switch_workspace",
      arguments: { workspaceId: "someone-elses-shop" },
    });

    expect(result.isError).toBe(true);
    expect(active.saved.size).toBe(0);
  });

  it("still takes an API key on /mcp, as a header or a bearer token", async () => {
    findAll.mockResolvedValue({
      data: { data: [], _metadata: { pagination: {} } },
    } as never);
    const ways: Record<string, string>[] = [
      { "x-api-key": "k:s" },
      { Authorization: "Bearer k:s" },
    ];
    for (const headers of ways) {
      const client = new Client({ name: "test", version: "1.0.0" });
      await client.connect(
        new StreamableHTTPClientTransport(new URL("https://mcp.test/mcp"), {
          fetch: (url, init) => call(url.toString(), init),
          requestInit: { headers },
        }),
      );
      await client.callTool({ name: "list_chatbots", arguments: {} });
      expect(findAll.mock.calls.at(-1)?.[0]?.auth).toBe("k:s");
    }
  });
});
