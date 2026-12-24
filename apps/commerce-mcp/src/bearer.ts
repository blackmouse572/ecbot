// The bearer is the shop's own credentials, sealed with AES-GCM under
// BEARER_KEY. The worker keeps no state: whoever holds the bearer (Ecbot,
// encrypted at rest) can use the shop, and only this worker can read it.
// A shop signs out by revoking the key on its sales platform.

export interface Grant {
  /** Provider id, such as "sapo". A bearer works only on its provider's path. */
  provider: string;
  credentials: Record<string, string>;
}

// Binds a sealed grant to this format, so a future format can't be misread.
const AAD = new TextEncoder().encode("commerce-mcp/v1");

export async function seal(grant: Grant, keyHex: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(grant));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: AAD },
    await importKey(keyHex),
    plain,
  );
  const out = new Uint8Array(iv.length + sealed.byteLength);
  out.set(iv);
  out.set(new Uint8Array(sealed), iv.length);
  return toBase64Url(out);
}

/** Undefined for anything this worker did not seal with the same key. */
export async function open(
  bearer: string,
  keyHex: string,
): Promise<Grant | undefined> {
  try {
    const bytes = fromBase64Url(bearer);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.slice(0, 12), additionalData: AAD },
      await importKey(keyHex),
      bytes.slice(12),
    );
    const grant = JSON.parse(new TextDecoder().decode(plain)) as Grant;
    if (typeof grant.provider !== "string" || !grant.credentials) return;
    return grant;
  } catch {
    return undefined;
  }
}

function importKey(hex: string) {
  const raw = new Uint8Array(hex.match(/../g)!.map((b) => parseInt(b, 16)));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array {
  const b = atob(s.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
