import { afterEach, describe, expect, it, vi } from "vitest";
import { open } from "../src/bearer";
import { app } from "../src/index";
import { fakePlatform } from "./fake-platform";
import { bearerFor, connect, KEY } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

const callback = "https://app.test/tools/marketplace/callback?sessionId=s1";

function form(fields: Record<string, string>) {
  return { method: "POST", body: new URLSearchParams(fields) };
}

describe("connect page", () => {
  it("shows the provider's fields", async () => {
    const res = await app.request(
      `/sapo/authorize?redirect_uri=${encodeURIComponent(callback)}`,
    );
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Kết nối cửa hàng Sapo");
    expect(html).toContain(
      'name="apiSecret" required autocomplete="off" type="password"',
    );
    expect(html).toContain('action="authorize"');
  });

  it("is not found for an unknown provider", async () => {
    expect((await app.request("/shopee/authorize")).status).toBe(404);
  });

  it("refuses to send a bearer to an origin that is not allowed", async () => {
    const evil = encodeURIComponent("https://evil.test/steal");
    expect(
      (await app.request(`/sapo/authorize?redirect_uri=${evil}`)).status,
    ).toBe(400);
    const res = await app.request(
      "/haravan/authorize",
      form({ redirect_uri: "https://evil.test/steal", accessToken: "t" }),
    );
    expect(res.status).toBe(400);
  });

  it("checks the credentials, then redirects with the sealed bearer", async () => {
    const calls = fakePlatform({
      "GET /com/shop.json": { shop: { name: "Mộc" } },
    });
    const res = await app.request(
      "/haravan/authorize",
      form({ redirect_uri: callback, accessToken: "tok" }),
    );
    expect(calls[0].headers.get("authorization")).toBe("Bearer tok");
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get("location")!);
    expect(to.origin + to.pathname).toBe(
      "https://app.test/tools/marketplace/callback",
    );
    expect(to.searchParams.get("sessionId")).toBe("s1");
    expect(await open(to.searchParams.get("code")!, KEY)).toEqual({
      provider: "haravan",
      credentials: { accessToken: "tok" },
    });
  });

  it("shows the bearer when there is nowhere to send it", async () => {
    fakePlatform({ "GET /com/shop.json": { shop: {} } });
    const res = await app.request(
      "/haravan/authorize",
      form({ accessToken: "tok" }),
    );
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Đã kết nối Haravan");
  });

  it("says so when the platform rejects the key", async () => {
    fakePlatform({ "GET /com/shop.json": new Response("{}", { status: 401 }) });
    const res = await app.request(
      "/haravan/authorize",
      form({ redirect_uri: callback, accessToken: "bad" }),
    );
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Haravan không nhận khoá API này");
  });

  it("asks for every field", async () => {
    const res = await app.request(
      "/sapo/authorize",
      form({ store: "moc", apiKey: "k" }),
    );
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("Vui lòng điền đủ các ô.");
  });
});

describe("/mcp", () => {
  it("needs a bearer", async () => {
    const res = await app.request("/sapo/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(res.status).toBe(401);
  });

  it("refuses another provider's bearer", async () => {
    const bearer = await bearerFor("pancake", { shopId: "1", apiKey: "k" });
    const res = await app.request("/sapo/mcp", {
      method: "POST",
      headers: {
        authorization: `Bearer ${bearer}`,
        "content-type": "application/json",
      },
      body: "{}",
    });
    expect(res.status).toBe(401);
  });

  it.each([
    ["sapo", { store: "moc", apiKey: "k", apiSecret: "s" }, []],
    ["haravan", { accessToken: "t" }, []],
    ["pancake", { shopId: "1", apiKey: "k" }, ["pancake_lookup_address"]],
  ])(
    "lists the shared tools for %s, prefixed",
    async (provider, creds, extra) => {
      const client = await connect(
        `/${provider}/mcp`,
        await bearerFor(provider, creds),
      );
      const { tools } = await client.listTools();
      const shared = [
        "search_products",
        "get_product",
        "check_stock",
        "list_branches",
        "find_customers",
        "find_orders",
        "create_customer",
        "create_order",
      ].map((t) => `${provider}_${t}`);
      expect(tools.map((t) => t.name).sort()).toEqual(
        [...shared, ...extra].sort(),
      );
      const create = tools.find((t) => t.name === `${provider}_create_order`)!;
      expect(create.annotations).toEqual({
        readOnlyHint: false,
        destructiveHint: false,
      });
      expect(tools.every((t) => t.annotations?.destructiveHint !== true)).toBe(
        true,
      );
    },
  );
});
