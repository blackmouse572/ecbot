// Users connect with their client credential (`key:secret`). Clients that
// can set a custom header send x-api-key; clients that only take a bearer
// token (e.g. Codex's --bearer-token-env-var) send Authorization: Bearer.
export function readApiKey(headers: Headers): string | null {
  const apiKey = headers.get("x-api-key");
  if (apiKey) return apiKey;

  const bearer = /^bearer\s+(.+)$/i.exec(headers.get("authorization") ?? "");
  return bearer?.[1] ?? null;
}

// Whether a request carries an API key rather than a token from OAuth
// sign-in. Tokens this worker issues are `userId:grantId:secret`; an API key
// is `key:secret`. No credential at all is an OAuth client's first try,
// which must get the 401 that points it at sign-in.
export function isApiKeyRequest(headers: Headers): boolean {
  if (headers.get("x-api-key")) return true;
  const token = readApiKey(headers);
  return token !== null && token.split(":").length !== 3;
}
