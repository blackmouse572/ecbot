import * as z from "zod";

// Parsed once at module load, as in apps/mcp: a misconfigured worker fails
// before it serves a request. Workers put their vars and secrets on
// process.env (nodejs_compat_populate_process_env).
export const envSchema = z.object({
  // AES-256 key, as 64 hex characters, that seals each shop's credentials
  // into the bearer the shop's MCP client (Ecbot) sends back. Changing it
  // signs every connected shop out.
  BEARER_KEY: z
    .string()
    .regex(/^[0-9a-f]{64}$/i, "BEARER_KEY must be 32 bytes written as hex"),
  // Origins the consent page may send a bearer back to, comma separated
  // (for Ecbot: the app's origin). With none set, the page shows the bearer
  // instead of redirecting.
  ALLOWED_REDIRECT_ORIGINS: z
    .string()
    .default("")
    .transform((s) =>
      s
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
    ),
});

export const env = envSchema.parse(process.env);
