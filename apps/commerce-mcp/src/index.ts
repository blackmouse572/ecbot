import {
  createMcpHandler,
  McpServer,
  originValidationResponse,
} from "@modelcontextprotocol/server";
import { Hono } from "hono";
import { open, seal } from "./bearer";
import {
  renderBearerPage,
  renderConsentPage,
  renderErrorPage,
} from "./consent-page";
import { env } from "./env";
import { ShopError } from "./http";
import { findProvider } from "./providers";
import type { Provider } from "./shop";
import { registerShopTools } from "./tools";

interface Connection {
  provider: Provider;
  credentials: Record<string, string>;
}

// One server per request, bound to the shop the bearer names.
const mcp = createMcpHandler(({ authInfo }) => {
  const { provider, credentials } = authInfo!.extra as unknown as Connection;
  const server = new McpServer(
    { name: `commerce-mcp-${provider.id}`, version: "0.1.0" },
    { capabilities: { tools: {} } },
  );
  registerShopTools(server, provider, provider.connect(credentials));
  return server;
});

export const app = new Hono();

app.get("/health", (c) => c.text("ok"));

// Ecbot's ECCHO install opens <baseUrl>/authorize?redirect_uri=..., where
// baseUrl ends in /<provider>. The shop enters its API credentials; they are
// checked against the platform, sealed into a bearer and sent back as ?code.
app.get("/:provider/authorize", (c) => {
  const provider = findProvider(c.req.param("provider"));
  if (!provider) return c.notFound();
  const redirectUri = c.req.query("redirect_uri") || undefined;
  if (redirectUri && !isAllowedRedirect(redirectUri)) {
    return c.html(renderErrorPage("Địa chỉ quay lại không được phép."), 400);
  }
  return c.html(renderConsentPage({ provider, redirectUri }));
});

app.post("/:provider/authorize", async (c) => {
  const provider = findProvider(c.req.param("provider"));
  if (!provider) return c.notFound();
  const form = await c.req.formData();
  const redirectUri =
    String(form.get("redirect_uri") ?? "").trim() || undefined;
  if (redirectUri && !isAllowedRedirect(redirectUri)) {
    return c.html(renderErrorPage("Địa chỉ quay lại không được phép."), 400);
  }

  const credentials: Record<string, string> = {};
  for (const field of provider.fields) {
    credentials[field.name] = String(form.get(field.name) ?? "").trim();
  }
  if (Object.values(credentials).some((v) => !v)) {
    return c.html(
      renderConsentPage({
        provider,
        redirectUri,
        error: "Vui lòng điền đủ các ô.",
      }),
      400,
    );
  }

  try {
    await provider.connect(credentials).ping();
  } catch (err) {
    const rejected =
      err instanceof ShopError && (err.status === 401 || err.status === 403);
    const error = rejected
      ? `${provider.name} không nhận khoá API này. Kiểm tra lại khoá và quyền của ứng dụng.`
      : `Không kết nối được tới ${provider.name}. Kiểm tra lại thông tin rồi thử lại.`;
    return c.html(renderConsentPage({ provider, redirectUri, error }), 400);
  }

  const bearer = await seal(
    { provider: provider.id, credentials },
    env.BEARER_KEY,
  );
  if (!redirectUri) return c.html(renderBearerPage(provider, bearer));
  const url = new URL(redirectUri);
  url.searchParams.set("code", bearer);
  return c.redirect(url.toString());
});

app.all("/:provider/mcp", async (c) => {
  const provider = findProvider(c.req.param("provider"));
  if (!provider) return c.notFound();
  // MCP servers must validate Origin against DNS rebinding. No browser
  // origin is allowed; MCP clients send none.
  const rejected = originValidationResponse(c.req.raw, []);
  if (rejected) return rejected;

  const auth = c.req.header("authorization") ?? "";
  const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const grant = bearer ? await open(bearer, env.BEARER_KEY) : undefined;
  // A bearer for another provider is refused too: its credentials mean
  // nothing to this platform.
  if (!grant || grant.provider !== provider.id) {
    return c.json(
      {
        message: `Connect the shop at /${provider.id}/authorize and send the bearer it gives.`,
      },
      401,
    );
  }

  const connection: Connection = { provider, credentials: grant.credentials };
  return mcp.fetch(c.req.raw, {
    authInfo: {
      token: bearer,
      clientId: provider.id,
      scopes: [],
      extra: connection as unknown as Record<string, unknown>,
    },
  });
});

function isAllowedRedirect(uri: string): boolean {
  try {
    return env.ALLOWED_REDIRECT_ORIGINS.includes(new URL(uri).origin);
  } catch {
    return false;
  }
}

export default app;
