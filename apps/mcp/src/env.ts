import * as v from "valibot";

// Parsed once at module load, as in apps/edge: a misconfigured worker fails
// before it serves a request. Requires nodejs_compat_populate_process_env
// (default since compatibility_date 2025-04-01) so process.env carries the
// worker's vars.
export const envSchema = v.object({
  SERVER_URL: v.pipe(v.string(), v.url()),
  // "enterprise" on the Ecbot Cloud worker, set by the overlay's
  // wrangler.json. Tools for overlay-only routes are left out without it.
  ECCHO_EDITION: v.optional(v.picklist(["enterprise"])),
  // OAuth sign-in. Both set: assistants connect by URL and sign in on the
  // app's /mcp/connect page (the worker also needs the OAUTH_KV binding).
  // Unset: only API keys are accepted.
  PUBLIC_URL: v.optional(v.pipe(v.string(), v.url())),
  APP_URL: v.optional(v.pipe(v.string(), v.url())),
});

export const env = v.parse(envSchema, process.env);
