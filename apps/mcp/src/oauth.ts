import type { ActiveWorkspace } from "./active-workspace";
import {
  AuthorizationError,
  CimdFetchError,
  type OAuthHelpers,
} from "@cloudflare/workers-oauth-provider";
import { clientCredentialMcpPublicControllerRedeemV1 } from "@repo/client";
import type { Context } from "hono";
import { env } from "./env";
import type { GrantProps } from "./session";

// Sign-in for MCP clients (OAuth 2.1, as the MCP spec asks). The worker is
// the authorization server, with @cloudflare/workers-oauth-provider. People
// sign in where they always do, on the app: /authorize sends them to its
// /mcp/connect page with a consent handle bound to this browser. "Cho phép"
// there gets a one-time code from the API and comes back to
// /authorize/complete, which redeems the code server to server for a
// "<client> (MCP)" API key per ticked workspace and stores them, encrypted,
// in the grant. A key secret never passes through the browser.

export interface OAuthBindings {
  OAUTH_KV: KVNamespace;
  ACTIVE_WORKSPACE: DurableObjectNamespace<ActiveWorkspace>;
  OAUTH_PROVIDER: OAuthHelpers;
}

type OAuthContext = Context<{ Bindings: OAuthBindings }>;

export async function authorize(c: OAuthContext): Promise<Response> {
  const oauth = c.env.OAUTH_PROVIDER;
  try {
    const request = await oauth.parseAuthRequest(c.req.raw);
    const details = await oauth.describeConsent(request);
    const consent = await oauth.beginConsent(request);

    const page = new URL("/mcp/connect", env.APP_URL);
    page.searchParams.set("handle", consent.handle);
    page.searchParams.set("client", details.clientName);
    if (details.clientDomain)
      page.searchParams.set("domain", details.clientDomain);
    page.searchParams.set("redirect", details.redirectHost);
    if (details.redirectIsLoopback) page.searchParams.set("local", "1");

    consent.headers.set("Location", page.href);
    return new Response(null, { status: 302, headers: consent.headers });
  } catch (error) {
    return authorizationFailed(error);
  }
}

export async function completeAuthorization(
  c: OAuthContext,
): Promise<Response> {
  const oauth = c.env.OAUTH_PROVIDER;
  const handle = c.req.query("handle") ?? "";
  try {
    if (c.req.query("denied")) {
      const denied = await oauth.denyConsent(c.req.raw, handle);
      return new Response(null, { status: 302, headers: denied.headers });
    }

    // Checks the handle belongs to this browser before any key is made.
    const approved = await oauth.approveConsent(c.req.raw, handle);
    const result = await clientCredentialMcpPublicControllerRedeemV1({
      baseURL: env.SERVER_URL,
      adapter: "fetch",
      fetchOptions: { cache: "no-store" },
      body: { code: c.req.query("code") ?? "", handle },
    });
    const connection = result.data?.data;
    const status =
      "response" in result ? result.response?.status : result.status;
    // 401 means the code itself was refused; anything else (a rate limit, an
    // outage) is worth a retry rather than a fresh connect.
    if (!connection && status !== 401) {
      return page(
        "Ecbot couldn't finish the sign-in. Try again in a minute from your assistant.",
      );
    }
    if (!connection || connection.workspaces.length === 0) {
      return page(
        "This sign-in expired or was already used. Connect again from your assistant.",
      );
    }

    const { clientName } = await oauth.describeConsent(approved.request);
    const props: GrantProps = { workspaces: connection.workspaces };
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request,
      userId: connection.userId,
      metadata: { label: clientName },
      scope: approved.request.scope,
      props,
    });
    approved.headers.set("Location", redirectTo);
    return new Response(null, { status: 302, headers: approved.headers });
  } catch (error) {
    return authorizationFailed(error);
  }
}

// Only a validated client and redirect URI may receive an error redirect;
// anything else is shown here.
function authorizationFailed(error: unknown): Response {
  if (error instanceof AuthorizationError && error.redirectTo) {
    return Response.redirect(error.redirectTo, 302);
  }
  if (error instanceof AuthorizationError) return page(error.description);
  if (error instanceof CimdFetchError) {
    return page("This assistant could not be verified. Try again later.");
  }
  throw error;
}

function page(message: string): Response {
  const text = message.replace(
    /[&<>"']/g,
    (char) => `&#${char.charCodeAt(0)};`,
  );
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ecbot</title><p style="font:14px system-ui;max-width:28rem;margin:20vh auto;padding:0 16px">${text}</p>`,
    {
      status: 400,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
