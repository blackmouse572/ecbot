/** Same-origin path the dashboard's Sentry SDK sends to (see `tunnel` in Sentry.init). */
export const SENTRY_TUNNEL_PATH = "/api/diagnostics";

/** Bug reports carry an optional screenshot; anything bigger is not ours. */
const MAX_BYTES = 20 * 1024 * 1024;

type Send = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Passes a Sentry envelope on to Sentry. Browsers' tracking protection and ad
 * blockers drop requests to `*.ingest.sentry.io`, so the SDK posts here instead.
 *
 * Only envelopes for our own project (`dsn`, from the build env) are forwarded,
 * so this is not an open proxy. Without a DSN the route does not exist.
 */
export async function forwardToSentry(
  body: Uint8Array,
  dsn: string | undefined,
  send: Send = fetch,
): Promise<Response> {
  const ours = parseDsn(dsn);
  if (!ours) return new Response(null, { status: 404 });
  if (body.byteLength > MAX_BYTES) return new Response(null, { status: 413 });

  const newline = body.indexOf(0x0a);
  const theirs = parseDsn(
    readHeaderDsn(body.subarray(0, newline === -1 ? body.length : newline)),
  );
  if (
    !theirs ||
    theirs.host !== ours.host ||
    theirs.projectId !== ours.projectId
  ) {
    return new Response(null, { status: 400 });
  }

  const upstream = await send(
    `https://${ours.host}/api/${ours.projectId}/envelope/`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-sentry-envelope" },
      body,
    },
  );
  return new Response(upstream.body, { status: upstream.status });
}

function readHeaderDsn(line: Uint8Array): string | undefined {
  try {
    const header = JSON.parse(new TextDecoder().decode(line)) as {
      dsn?: unknown;
    };
    return typeof header.dsn === "string" ? header.dsn : undefined;
  } catch {
    return undefined;
  }
}

function parseDsn(
  dsn: string | undefined,
): { host: string; projectId: string } | undefined {
  if (!dsn) return undefined;
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "");
    if (url.protocol !== "https:" || !/^\d+$/.test(projectId)) return undefined;
    return { host: url.host, projectId };
  } catch {
    return undefined;
  }
}
