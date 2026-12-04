// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { forwardToSentry } from "../worker/sentry-tunnel";

const DSN = "https://abc123@o1.ingest.us.sentry.io/42";

function envelope(dsn: string, rest = '{"type":"feedback"}\n{}') {
  return new TextEncoder().encode(`${JSON.stringify({ dsn })}\n${rest}`);
}

function sentryOk() {
  return vi.fn(async () => new Response("{}", { status: 200 }));
}

describe("forwardToSentry", () => {
  it("forwards our project's envelope to Sentry's envelope endpoint", async () => {
    const send = sentryOk();
    const body = envelope(DSN);

    const res = await forwardToSentry(body, DSN, send);

    expect(res.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      "https://o1.ingest.us.sentry.io/api/42/envelope/",
      expect.objectContaining({ method: "POST", body }),
    );
  });

  it("returns 404 when Sentry is not configured", async () => {
    const send = sentryOk();
    const res = await forwardToSentry(envelope(DSN), undefined, send);
    expect(res.status).toBe(404);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["another project", "https://abc123@o1.ingest.us.sentry.io/99"],
    ["another host", "https://abc123@evil.example.com/42"],
  ])("refuses an envelope for %s", async (_, dsn) => {
    const send = sentryOk();
    const res = await forwardToSentry(envelope(dsn), DSN, send);
    expect(res.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a body that is not an envelope", async () => {
    const send = sentryOk();
    const res = await forwardToSentry(
      new TextEncoder().encode("hello"),
      DSN,
      send,
    );
    expect(res.status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("refuses a body over the size cap", async () => {
    const send = sentryOk();
    const res = await forwardToSentry(
      new Uint8Array(20 * 1024 * 1024 + 1),
      DSN,
      send,
    );
    expect(res.status).toBe(413);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps binary attachments (screenshots) byte for byte", async () => {
    const send = sentryOk();
    const header = new TextEncoder().encode(
      `${JSON.stringify({ dsn: DSN })}\n`,
    );
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00]);
    const body = new Uint8Array([...header, ...png]);

    await forwardToSentry(body, DSN, send);

    expect(send.mock.calls[0][1].body).toBe(body);
  });
});
