import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import {
  createMcpHandler,
  originValidationResponse,
} from "@modelcontextprotocol/server";
import { Hono } from "hono";
import { isApiKeyRequest, readApiKey } from "./api-key";
import { env } from "./env";
import { authorize, completeAuthorization, type OAuthBindings } from "./oauth";
import { createEcbotServer } from "./server";
import type { GrantProps, WorkspaceSession } from "./session";

// The key is passed through as authInfo, unverified: apps/api checks it on
// every call, so a wrong key surfaces as a tool error from the API.
const mcp = createMcpHandler(({ authInfo }) =>
  createEcbotServer(
    authInfo!.token,
    authInfo!.extra?.listingTools === true,
    authInfo!.extra?.session as WorkspaceSession | undefined,
  ),
);

async function serveMcp(
  request: Request,
  apiKey: string,
  session?: WorkspaceSession,
): Promise<Response> {
  // MCP servers must validate Origin against DNS rebinding. No browser
  // origin is allowed; MCP clients send none.
  const rejected = originValidationResponse(request, []);
  if (rejected) return rejected;

  // Peek at the JSON-RPC method: only a tools/list looks up permissions.
  const listingTools = await request
    .clone()
    .json()
    .then(
      (body) => (body as { method?: unknown }).method === "tools/list",
      () => false,
    );

  return mcp.fetch(request, {
    authInfo: {
      token: apiKey,
      clientId: "ecbot-client-credential",
      scopes: [],
      extra: { listingTools, session },
    },
  });
}

export const app = new Hono<{ Bindings: OAuthBindings }>();

app.get("/health", (c) => c.text("ok"));

app.all("/mcp", async (c) => {
  const apiKey = readApiKey(c.req.raw.headers);
  if (!apiKey) {
    return c.json(
      {
        message:
          "Send your Ecbot API key in the x-api-key header or as a bearer token.",
      },
      401,
    );
  }
  return serveMcp(c.req.raw, apiKey);
});

app.get("/authorize", authorize);
app.get("/authorize/complete", completeAuthorization);

// /mcp with a token from OAuth sign-in. The grant holds a key per connected
// workspace; which one tools use is kept per grant, so switch_workspace
// lasts across requests and reconnects.
const ACTIVE_TTL_SECONDS = 60 * 60 * 24 * 60;

export const oauthMcpHandler = {
  async fetch(
    request: Request,
    bindings: OAuthBindings,
    ctx: ExecutionContext & { props: GrantProps; auth: { token: string } },
  ): Promise<Response> {
    const { workspaces } = ctx.props;
    const grantId = ctx.auth.token.split(":")[1];
    const activeKey = `mcp-active:${grantId}`;
    const savedId = await bindings.OAUTH_KV.get(activeKey);
    const active = workspaces.find((w) => w.id === savedId) ?? workspaces[0];

    return serveMcp(request, active.apiKey, {
      workspaces,
      activeId: active.id,
      switchTo: (workspaceId) =>
        bindings.OAUTH_KV.put(activeKey, workspaceId, {
          expirationTtl: ACTIVE_TTL_SECONDS,
        }),
    });
  },
};

const DAY = 60 * 60 * 24;

// Without PUBLIC_URL and APP_URL the worker takes API keys only, as before.
const provider =
  env.PUBLIC_URL && env.APP_URL
    ? new OAuthProvider<OAuthBindings>({
        apiRoute: "/mcp",
        apiHandler: oauthMcpHandler as never,
        defaultHandler: app as never,
        authorizeEndpoint: "/authorize",
        tokenEndpoint: "/oauth/token",
        clientRegistrationEndpoint: "/oauth/register",
        clientIdMetadataDocumentEnabled: true,
        resourceMetadata: { resource: new URL("/mcp", env.PUBLIC_URL).href },
        accessTokenTTL: 60 * 60,
        // An assistant used at least monthly never has to sign in again.
        refreshTokenTTL: 30 * DAY,
        refreshTokenIdleTTL: 30 * DAY,
      })
    : undefined;

export default {
  fetch(
    request: Request,
    bindings: OAuthBindings,
    ctx: ExecutionContext,
  ): Promise<Response> | Response {
    const { pathname } = new URL(request.url);
    const keyed = pathname === "/mcp" && isApiKeyRequest(request.headers);
    if (!provider || keyed) return app.fetch(request, bindings, ctx);
    return provider.fetch(request, bindings, ctx);
  },
};
