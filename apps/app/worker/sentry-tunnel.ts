/** Same-origin path the dashboard's Sentry SDK sends to (see `tunnel` in Sentry.init). */
export const SENTRY_TUNNEL_PATH = "/api/diagnostics";

/** Bug reports carry an optional screenshot; anything bigger is not ours. */
export const MAX_BYTES = 20 * 1024 * 1024;

/** Sentry's answers the SDK reads to back off; same-origin lets it see them. */
const PASSED_HEADERS = ["X-Sentry-Rate-Limits", "Retry-After"];

type Send = (url: string, init: RequestInit) => Promise<Response>;

/**
 * Passes a Sentry envelope on to Sentry. Browsers' tracking protection and ad
 * blockers drop requests to `*.ingest.sentry.io`, so the SDK posts here instead.
 *
 * Only envelopes for our own project (`dsn`, from the worker env) are forwarded,
 * so this is not an open proxy. Without a DSN the route does not exist. The
 * body is read with a running cap, so an oversized post never fills the isolate.
 */
export async function forwardToSentry(
  request: Request,
  dsn: string | undefined,
  send: Send = fetch,
): Promise<Response> {
  const ours = parseDsn(dsn);
  if (!ours) return new Response(null, { status: 404 });

  const body = await readCapped(request);
  if (!body) return new Response(null, { status: 413 });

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
  const headers = new Headers();
  for (const name of PASSED_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}

/** The body, or null once it passes MAX_BYTES (declared or actually sent). */
async function readCapped(request: Request): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return null;
  if (!request.body) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      return null;
    }

    chunks.push(value);
  }

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return body;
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
