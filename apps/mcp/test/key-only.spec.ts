import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Without PUBLIC_URL and APP_URL the worker takes API keys only, as it did
// before OAuth sign-in: no provider, no challenge, no /authorize.

let worker: typeof import("../src/index").default;
const saved = {
  PUBLIC_URL: process.env.PUBLIC_URL,
  APP_URL: process.env.APP_URL,
};

beforeAll(async () => {
  delete process.env.PUBLIC_URL;
  delete process.env.APP_URL;
  vi.resetModules();
  worker = (await import("../src/index")).default;
});

afterAll(() => {
  Object.assign(process.env, saved);
});

const call = (path: string, init?: RequestInit) =>
  worker.fetch(
    new Request(new URL(path, "https://mcp.test"), init),
    {} as never,
    { waitUntil() {}, passThroughOnException() {} } as never,
  );

describe("API keys only", () => {
  it("asks for an API key, with no OAuth challenge", async () => {
    const res = await call("/mcp", { method: "POST" });

    expect(res.status).toBe(401);
    expect(res.headers.get("WWW-Authenticate")).toBeNull();
    expect(await res.json()).toEqual({
      message:
        "Send your Ecbot API key in the x-api-key header or as a bearer token.",
    });
  });

  it("publishes no OAuth metadata", async () => {
    const res = await call("/.well-known/oauth-authorization-server");

    expect(res.status).toBe(404);
  });
});
