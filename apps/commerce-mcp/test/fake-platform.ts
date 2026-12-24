import { vi } from "vitest";

export interface Call {
  method: string;
  url: URL;
  headers: Headers;
  body?: unknown;
}

type Handler = (call: Call) => unknown;

// Stands in for a sales platform: each route is "METHOD /path" (the URL's
// pathname) and returns the JSON body; a route may return a Response for an
// error. Every call is recorded for the test to check.
export function fakePlatform(routes: Record<string, Handler | unknown>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    async (input: string | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const call: Call = {
        method: (init.method ?? "GET").toUpperCase(),
        url,
        headers: new Headers(init.headers),
        body: init.body ? JSON.parse(String(init.body)) : undefined,
      };
      calls.push(call);
      const key = `${call.method} ${url.pathname}`;
      if (!(key in routes)) return new Response("not found", { status: 404 });
      const route = routes[key];
      const result =
        typeof route === "function" ? (route as Handler)(call) : route;
      if (result instanceof Response) return result;
      return Response.json(result);
    },
  );
  return calls;
}
