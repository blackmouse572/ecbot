// Pure pieces of `pnpm setup:local`: reading and editing .env files, and
// deciding what to fill. No I/O here beyond what the caller passes in, so the
// rules can be tested without touching a real checkout.

import crypto from "node:crypto";

const LINE = /^(\s*(?:export\s+)?)([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.*)$/;

/** Parse one raw value the way dotenv does for the cases our examples use. */
function unquote(raw) {
  const value = raw.trim();
  const quoted = value.match(/^(["'])(.*)\1$/);
  if (quoted) return { value: quoted[2], quote: quoted[1] };
  // Unquoted: a ` #` starts a trailing comment.
  return { value: value.replace(/\s+#.*$/, ""), quote: "" };
}

/**
 * An editable .env file. Keeps every line it doesn't touch byte-for-byte, and
 * keeps an edited line's quoting style, so a diff of the result shows only
 * the values that changed.
 */
export class EnvFile {
  constructor(text = "") {
    this.lines = text.split("\n");
    this.changed = [];
  }

  #find(key) {
    return this.lines.findIndex((line) => {
      const m = line.match(LINE);
      return m && m[2] === key;
    });
  }

  has(key) {
    return this.#find(key) !== -1;
  }

  /** The value, or '' when the key is absent or empty. */
  get(key) {
    const i = this.#find(key);
    if (i === -1) return "";
    return unquote(this.lines[i].match(LINE)[4]).value;
  }

  set(key, value) {
    const i = this.#find(key);
    if (i === -1) {
      // Append before a trailing blank line, so the file keeps ending in
      // exactly one newline.
      const at =
        this.lines.length && this.lines[this.lines.length - 1] === ""
          ? this.lines.length - 1
          : this.lines.length;
      this.lines.splice(at, 0, `${key}=${value}`);
    } else {
      const [, lead, name, eq, raw] = this.lines[i].match(LINE);
      const { quote } = unquote(raw);
      this.lines[i] = `${lead}${name}${eq}${quote}${value}${quote}`;
    }
    this.changed.push(key);
  }

  /** Set only when empty. Returns whether it wrote. */
  fill(key, value) {
    if (this.get(key) !== "") return false;
    this.set(key, value);
    return true;
  }

  toString() {
    return this.lines.join("\n");
  }
}

const ALNUM = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function randomAlnum(length, bytes = crypto.randomBytes) {
  const buf = bytes(length);
  let out = "";
  for (let i = 0; i < length; i++) out += ALNUM[buf[i] % ALNUM.length];
  return out;
}

/**
 * A key/secret pair shaped like the API's own (`<env>_<25>` / 35 chars).
 * Neither half may contain ':', which is the x-api-key separator.
 */
export function randomApiKeyPair(bytes = crypto.randomBytes) {
  return {
    key: `local_${randomAlnum(25, bytes)}`,
    secret: randomAlnum(35, bytes),
  };
}

export function splitPair(value) {
  const [key, secret, ...rest] = (value ?? "").split(":");
  return key && secret && !rest.length ? { key, secret } : null;
}

/** Placeholders shipped in examples that must never reach a running stack. */
export function isPlaceholder(value) {
  return (
    value === "" || /^your[-_]/i.test(value) || /replace[-_]this/i.test(value)
  );
}

/**
 * What apps/api/.env needs so the Cloud Tasks emulator (in Docker) can post
 * tasks back to the API on the host: a URL the container resolves
 * (host.docker.internal, mapped in docker-compose.yml) and an API that listens
 * beyond loopback. A public backend URL (a tunnel) is left alone. Returns only
 * the keys to change; nothing while the emulator is off.
 */
export function emulatorReachability({
  emulatorHost,
  httpHost,
  httpPort,
  backendUrl,
}) {
  if (!emulatorHost) return {};
  const patch = {};
  const loopback = ["", "localhost", "127.0.0.1"];
  if (loopback.includes(httpHost)) patch.HTTP_HOST = "0.0.0.0";
  let backendHost = "";
  try {
    backendHost = new URL(backendUrl).hostname;
  } catch {
    // empty or not a URL: replace it below
  }
  if (
    isPlaceholder(backendUrl) ||
    backendHost === "example.id" ||
    loopback.includes(backendHost)
  ) {
    patch.API_BACKEND_URL = `http://host.docker.internal:${httpPort}`;
  }
  return patch;
}

/**
 * Local origins the API should accept credentialed requests from.
 *
 * `*` is not a working default: the CORS middleware turns credentials off for
 * a wildcard (browsers refuse the combination), and every app sends
 * credentials. So `*` or empty becomes the explicit list; an explicit list the
 * user already wrote is extended with any origin passed in, never replaced.
 */
export function mergeCorsOrigins(current, origins) {
  const value = current.trim();
  if (value === "" || value === "*") {
    return { value: origins.join(","), replacedWildcard: value === "*" };
  }
  const list = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const origin of origins) if (!list.includes(origin)) list.push(origin);
  return { value: list.join(","), replacedWildcard: false };
}

/**
 * Resolve a pair that has to match across files: an owner file that stores it
 * and consumer files that present it.
 *
 * - Whichever side already has a pair wins, and is copied to empty sides.
 * - Only when nobody has one is a new pair generated.
 * - A consumer holding a *different* pair is reported, not overwritten: it
 *   may point at a remote API on purpose.
 */
export function resolvePair({ owner, consumers, generate }) {
  const known = owner.read() ?? consumers.map((c) => c.read()).find(Boolean);
  const pair = known ?? generate();
  const conflicts = [];

  if (!owner.read()) owner.write(pair);
  for (const consumer of consumers) {
    const current = consumer.read();
    if (!current) consumer.write(pair);
    else if (current.key !== pair.key || current.secret !== pair.secret) {
      conflicts.push(consumer.label);
    }
  }
  return { pair, generated: !known, conflicts };
}

/**
 * Values nobody but the user can supply. `required` ones are asked for on every
 * interactive run until set; optional groups are offered once per run.
 */
export const MANUAL_VALUES = [
  {
    group: "LLM access",
    why: "A server-wide OpenRouter key. Skip it if you will add an AI provider in the app (Settings, This server, AI). Knowledge search by meaning still uses OpenRouter.",
    where: "https://openrouter.ai/keys",
    values: [{ file: "ai", key: "OPENROUTER_API_KEY", secret: true }],
  },
  {
    group: "Email (invitations, password reset)",
    why: "Without it the API logs emails instead of sending them.",
    where: "https://resend.com/api-keys",
    values: [
      { file: "api", key: "RESEND_API_KEY", secret: true },
      {
        file: "api",
        key: "EMAIL_FROM",
        example: "Ecbot <noreply@yourdomain.com>",
      },
      // Optional: sender for alerts and billing, falls back to EMAIL_FROM.
      {
        file: "api",
        key: "EMAIL_FROM_NOTIFICATION",
        example: "Ecbot <alerts@yourdomain.com>",
      },
      // Optional: shown as the support address in emails, left out if empty.
      { file: "api", key: "EMAIL_SUPPORT", example: "support@yourdomain.com" },
    ],
  },
  {
    group: "Facebook channels",
    why: "Needed only to connect Facebook pages.",
    where: "https://developers.facebook.com/apps",
    values: [
      { file: "api", key: "FACEBOOK_APP_ID" },
      { file: "api", key: "FACEBOOK_APP_SECRET", secret: true },
      { file: "app", key: "VITE_FACEBOOK_APP_ID", sameAs: "FACEBOOK_APP_ID" },
    ],
  },
  {
    group: "Instagram channel",
    why: "Needed only to connect Instagram accounts. Use the Instagram app id and secret from the Meta app's Instagram API setup, not the Facebook ones.",
    where: "https://developers.facebook.com/apps",
    values: [
      { file: "api", key: "INSTAGRAM_APP_ID" },
      { file: "api", key: "INSTAGRAM_APP_SECRET", secret: true },
      { file: "app", key: "VITE_INSTAGRAM_APP_ID", sameAs: "INSTAGRAM_APP_ID" },
    ],
  },
  {
    group: "Web crawling for knowledge bases",
    why: "Needed only to import websites into a knowledge base.",
    where: "https://www.firecrawl.dev/app/api-keys",
    values: [{ file: "ai", key: "FIRECRAWL_API_KEY", secret: true }],
  },
  {
    group: "Composio tools",
    why: "Needed only for the Composio built-in tools.",
    where: "https://app.composio.dev",
    values: [{ file: "api", key: "COMPOSIO_API_KEY", secret: true }],
  },
];

/** The manual values still empty in the given files. */
export function missingManual(files, { requiredOnly = false } = {}) {
  return MANUAL_VALUES.filter((g) => !requiredOnly || g.required)
    .map((group) => ({
      ...group,
      values: group.values.filter(
        (v) =>
          !v.sameAs && files[v.file] && isPlaceholder(files[v.file].get(v.key)),
      ),
    }))
    .filter((group) => group.values.length);
}

/**
 * The token apps/api presents to apps/ai (API_INTERNAL_TOKEN); both .env files
 * must hold the same one. apps/api's wins when they differ, the other side is
 * copied when only one has it, and a new one is generated when neither does.
 */
export function resolveInternalToken({ api, ai, generate }) {
  const value = api || ai || generate();
  return { value, writeApi: api !== value, writeAi: ai !== value };
}

/**
 * POSTGRES_PASSWORD for the compose `database` container, and the matching
 * apps/api DATABASE_URL. Postgres only reads the password when its volume is
 * created, so an existing install keeps the one in its local DATABASE_URL; a
 * fresh install gets a random one. A hosted DATABASE_URL is never touched.
 * Returns an empty password when the existing one can't be reused.
 */
export function resolvePostgresPassword({
  current,
  databaseUrl,
  apiEnvIsNew,
  generate,
}) {
  if (current) return { password: current, databaseUrl };
  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    return { password: generate(), databaseUrl };
  }
  const isComposeDb =
    ["localhost", "127.0.0.1", "db"].includes(url.hostname) &&
    (url.port || "5432") === "5432";
  if (!isComposeDb) return { password: generate(), databaseUrl };
  if (!apiEnvIsNew) {
    // docker-compose.yml puts POSTGRES_PASSWORD into URLs unencoded, so only
    // a URL-safe password can be shared. Otherwise return none; the caller
    // tells the user to set one.
    const safe = /^[A-Za-z0-9._~-]+$/.test(url.password);
    return { password: safe ? url.password : "", databaseUrl };
  }
  url.password = generate();
  return { password: url.password, databaseUrl: url.toString() };
}

const AI_ENVS = ["development", "staging", "production"];
const AI_ENV_ALIASES = {
  dev: "development",
  prod: "production",
  stage: "staging",
};

/**
 * apps/ai's ENV accepts only development, staging and production. Returns the
 * value to write, or null when the current one is accepted.
 */
export function normalizeAiEnv(value) {
  if (AI_ENVS.includes(value)) return null;
  return AI_ENV_ALIASES[value] ?? "development";
}

/**
 * OAUTH_TOKEN_ENCRYPT_KEY is an AES-256-GCM key read as hex, so it must be 32
 * bytes: 64 hex characters (#231).
 */
export function isEnvelopeKey(value) {
  return /^[0-9a-f]{64}$/i.test(value);
}
