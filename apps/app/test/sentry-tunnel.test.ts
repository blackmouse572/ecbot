// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../worker/index";
import { MAX_BYTES, forwardToSentry } from "../worker/sentry-tunnel";

const DSN = "https://abc123@o1.ingest.us.sentry.io/42";

function envelope(dsn: string, rest = '{"type":"feedback"}\n{}') {
  return new TextEncoder().encode(`${JSON.stringify({ dsn })}\n${rest}`);
}

function post(body: BodyInit, headers?: HeadersInit) {
  return new Request("https://app.example/api/diagnostics", {
    method: "POST",
    body,
    headers,
  });
}

function sentryOk(headers?: HeadersInit) {
  return vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response("{}", { status: 200, headers }),
  );
}

describe("forwardToSentry", () => {
  it("forwards our project's envelope to Sentry's envelope endpoint", async () => {
    const send = sentryOk();
    const body = envelope(DSN);

    const res = await forwardToSentry(post(body), DSN, send);

    expect(res.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      "https://o1.ingest.us.sentry.io/api/42/envelope/",
      expect.objectContaining({ method: "POST", body }),
    );
  });

  it("returns 404 when Sentry is not configured", async () => {
    const send = sentryOk();
    const res = await forwardToSentry(post(envelope(DSN)), undefined, send);
    expect(res.status).toBe(404);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["another project", "https://abc123@o1.ingest.us.sentry.io/99"],
    ["another host", "https://abc123@evil.example.com/42"],
  ])("refuses an envelope for %s", async (_, dsn) => {
    const send = sentryOk();
    const res = await forwardToSentry(post(envelope(dsn)), DSN, send);
    expect(res.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a body that is not an envelope", async () => {
    const send = sentryOk();
    const res = await forwardToSentry(post("hello"), DSN, send);
    expect(res.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a declared oversize body before reading it", async () => {
    const send = sentryOk();
    const request = post("x", { "content-length": String(MAX_BYTES + 1) });
    const read = vi.spyOn(request, "arrayBuffer");

    const res = await forwardToSentry(request, DSN, send);

    expect(res.status).toBe(413);
    expect(read).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("stops reading a body that grows past the cap", async () => {
    const send = sentryOk();
    const chunk = new Uint8Array(1024 * 1024);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(chunk);
        if (sent > 100) controller.close();
      },
    });

    const res = await forwardToSentry(
      new Request("https://app.example/api/diagnostics", {
        method: "POST",
        body: stream,
        // @ts-expect-error: Node needs duplex for a streamed body.
        duplex: "half",
      }),
      DSN,
      send,
    );

    expect(res.status).toBe(413);
    expect(sent).toBeLessThan(30);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps binary attachments (screenshots) byte for byte", async () => {
    const send = sentryOk();
    const header = new TextEncoder().encode(
      `${JSON.stringify({ dsn: DSN })}\n`,
    );
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00]);
    const body = new Uint8Array([...header, ...png]);

    await forwardToSentry(post(body), DSN, send);

    expect(send.mock.calls[0][1].body).toEqual(body);
  });

  it("passes Sentry's rate limit headers back to the SDK", async () => {
    const send = sentryOk({
      "X-Sentry-Rate-Limits": "60::organization",
      "X-Other": "no",
    });

    const res = await forwardToSentry(post(envelope(DSN)), DSN, send);

    expect(res.headers.get("X-Sentry-Rate-Limits")).toBe("60::organization");
    expect(res.headers.get("X-Other")).toBeNull();
  });
});

describe("worker route", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("serves the tunnel with the worker's VITE_SENTRY_DSN", async () => {
    const send = sentryOk();
    vi.stubGlobal("fetch", send);

    const res = await app.request(
      "/api/diagnostics",
      { method: "POST", body: envelope(DSN) },
      { VITE_SENTRY_DSN: DSN },
    );

    expect(res.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      "https://o1.ingest.us.sentry.io/api/42/envelope/",
      expect.anything(),
    );
  });
});
