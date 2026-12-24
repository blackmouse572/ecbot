// A failed call to a sales platform. The message is what the agent sees, so
// it says what went wrong in plain words; the platform's own error is kept
// when it gives one.
export class ShopError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 15_000;

/** Fetches JSON, turning HTTP errors and timeouts into a ShopError. */
export async function requestJson<T>(
  url: string,
  init: RequestInit = {},
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ShopError("The sales platform did not answer in time.");
  }
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = undefined;
  }
  if (!res.ok) {
    const detail = errorText(body);
    const base =
      res.status === 401 || res.status === 403
        ? "The sales platform rejected the shop's API key. Reconnect the tool with a valid key."
        : res.status === 404
          ? "Not found on the sales platform."
          : res.status === 429
            ? "The sales platform is rate limiting requests. Try again in a minute."
            : `The sales platform returned HTTP ${res.status}.`;
    throw new ShopError(detail ? `${base} ${detail}` : base, res.status);
  }
  return body as T;
}

// Sapo and Haravan send {errors: "..."} or {errors: {field: ["..."]}};
// Pancake sends {message} or {error: {message}}.
function errorText(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return;
  const b = body as Record<string, unknown>;
  const errors = b.errors ?? b.error ?? b.message;
  if (typeof errors === "string") return errors;
  if (errors && typeof errors === "object") {
    const e = errors as Record<string, unknown>;
    if (typeof e.message === "string") return e.message;
    return Object.entries(e)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : String(v)}`)
      .join("; ");
  }
}
