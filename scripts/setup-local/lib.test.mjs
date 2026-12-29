// node --test scripts/setup-local
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EnvFile,
  emulatorReachability,
  isPlaceholder,
  mergeCorsOrigins,
  isEnvelopeKey,
  normalizeAiEnv,
  resolveInternalToken,
  resolvePostgresPassword,
  missingManual,
  randomApiKeyPair,
  resolvePair,
  splitPair,
} from "./lib.mjs";

describe("EnvFile", () => {
  const text = [
    "# comment",
    "PLAIN=value",
    'QUOTED="with space"',
    "EMPTY=",
    'EMPTY_QUOTED=""',
    "INLINE=abc # note",
    "",
  ].join("\n");

  it("reads plain, quoted, empty and commented values", () => {
    const env = new EnvFile(text);
    assert.equal(env.get("PLAIN"), "value");
    assert.equal(env.get("QUOTED"), "with space");
    assert.equal(env.get("EMPTY"), "");
    assert.equal(env.get("EMPTY_QUOTED"), "");
    assert.equal(env.get("INLINE"), "abc");
    assert.equal(env.get("ABSENT"), "");
  });

  it("keeps quoting and every untouched line when setting", () => {
    const env = new EnvFile(text);
    env.set("EMPTY_QUOTED", "x");
    env.set("EMPTY", "y");
    assert.equal(
      env.toString(),
      text
        .replace('EMPTY_QUOTED=""', 'EMPTY_QUOTED="x"')
        .replace("EMPTY=\n", "EMPTY=y\n"),
    );
  });

  it("appends a missing key before the trailing newline", () => {
    const env = new EnvFile("A=1\n");
    env.set("B", "2");
    assert.equal(env.toString(), "A=1\nB=2\n");
  });

  it("fill never overwrites a set value", () => {
    const env = new EnvFile("A=keep\nB=\n");
    assert.equal(env.fill("A", "new"), false);
    assert.equal(env.fill("B", "new"), true);
    assert.equal(env.toString(), "A=keep\nB=new\n");
    assert.deepEqual(env.changed, ["B"]);
  });
});

describe("mergeCorsOrigins", () => {
  // `*` makes the API drop credentials, and the apps send them.
  it("replaces a wildcard with the explicit origins", () => {
    assert.deepEqual(mergeCorsOrigins("*", ["http://localhost:5173"]), {
      value: "http://localhost:5173",
      replacedWildcard: true,
    });
  });

  it("extends an explicit list without dropping or duplicating", () => {
    assert.equal(
      mergeCorsOrigins("https://app.example.com, http://localhost:5173", [
        "http://localhost:5173",
        "http://localhost:5174",
      ]).value,
      "https://app.example.com,http://localhost:5173,http://localhost:5174",
    );
  });
});

describe("api key pairs", () => {
  it("are shaped like the API key and never contain the separator", () => {
    const { key, secret } = randomApiKeyPair();
    assert.match(key, /^local_[A-Za-z0-9]{25}$/);
    assert.match(secret, /^[A-Za-z0-9]{35}$/);
  });

  it("split only well-formed key:secret values", () => {
    assert.deepEqual(splitPair("k:s"), { key: "k", secret: "s" });
    assert.equal(splitPair(""), null);
    assert.equal(splitPair("k:"), null);
    assert.equal(splitPair("k:s:x"), null);
  });
});

function slot(initial = null, label = "slot") {
  let value = initial;
  return {
    label,
    read: () => value,
    write: (p) => (value = p),
    get: () => value,
  };
}

describe("resolvePair", () => {
  const fresh = { key: "gen", secret: "gen" };

  it("generates one pair and gives it to everyone when nobody has one", () => {
    const owner = slot();
    const a = slot();
    const b = slot();
    const r = resolvePair({ owner, consumers: [a, b], generate: () => fresh });
    assert.equal(r.generated, true);
    assert.deepEqual([owner.get(), a.get(), b.get()], [fresh, fresh, fresh]);
  });

  it("copies the owner's pair to empty consumers", () => {
    const pair = { key: "k", secret: "s" };
    const owner = slot(pair);
    const a = slot();
    const r = resolvePair({ owner, consumers: [a], generate: () => fresh });
    assert.equal(r.generated, false);
    assert.deepEqual(a.get(), pair);
  });

  // e.g. a developer already pasted the key the seed printed into the app.
  it("adopts a consumer's pair when the owner has none", () => {
    const pair = { key: "k", secret: "s" };
    const owner = slot();
    const a = slot(pair);
    const b = slot();
    resolvePair({ owner, consumers: [a, b], generate: () => fresh });
    assert.deepEqual([owner.get(), b.get()], [pair, pair]);
  });

  it("reports a consumer holding a different pair instead of overwriting it", () => {
    const owner = slot({ key: "k", secret: "s" });
    const remote = slot({ key: "other", secret: "x" }, "apps/admin/.env");
    const r = resolvePair({
      owner,
      consumers: [remote],
      generate: () => fresh,
    });
    assert.deepEqual(r.conflicts, ["apps/admin/.env"]);
    assert.deepEqual(remote.get(), { key: "other", secret: "x" });
  });
});

describe("manual values", () => {
  it("treats example placeholders as unset", () => {
    assert.equal(isPlaceholder(""), true);
    assert.equal(
      isPlaceholder("your-64-char-secret-token-here_replace-this-value"),
      true,
    );
    assert.equal(isPlaceholder("sk-or-real"), false);
  });

  it("lists only what is still empty, required first-class", () => {
    const files = {
      api: new EnvFile("RESEND_API_KEY=re_x\nEMAIL_FROM=\n"),
      ai: new EnvFile("OPENROUTER_API_KEY=\n"),
      app: new EnvFile(""),
    };
    const missing = missingManual(files);
    assert.deepEqual(
      missing.map((g) => [g.group, g.values.map((v) => v.key)]).slice(0, 2),
      [
        ["LLM access", ["OPENROUTER_API_KEY"]],
        [
          "Email (invitations, password reset)",
          ["EMAIL_FROM", "EMAIL_FROM_NOTIFICATION", "EMAIL_SUPPORT"],
        ],
      ],
    );
    // AI providers can be added in the app, so no manual value blocks --check.
    assert.deepEqual(
      missingManual(files, { requiredOnly: true }).map((g) => g.group),
      [],
    );
  });
});

// The Cloud Tasks emulator runs in Docker and posts each task back to the API
// on the host: that needs a host name the container resolves and a port the
// API listens on beyond loopback.
describe("emulatorReachability", () => {
  const base = { httpHost: "localhost", httpPort: "8080" };

  it("changes nothing while the emulator is off", () => {
    assert.deepEqual(
      emulatorReachability({ ...base, emulatorHost: "", backendUrl: "" }),
      {},
    );
  });

  it("points the tasks at the host and listens beyond loopback", () => {
    assert.deepEqual(
      emulatorReachability({
        ...base,
        emulatorHost: "localhost:8123",
        backendUrl: "https://example.id",
      }),
      {
        HTTP_HOST: "0.0.0.0",
        API_BACKEND_URL: "http://host.docker.internal:8080",
      },
    );
  });

  it("also replaces a localhost backend URL, which the container cannot reach", () => {
    assert.deepEqual(
      emulatorReachability({
        emulatorHost: "localhost:8123",
        httpHost: "127.0.0.1",
        httpPort: "3000",
        backendUrl: "http://localhost:3000",
      }),
      {
        HTTP_HOST: "0.0.0.0",
        API_BACKEND_URL: "http://host.docker.internal:3000",
      },
    );
  });

  it("keeps a public backend URL (a tunnel) and a host already listening widely", () => {
    assert.deepEqual(
      emulatorReachability({
        emulatorHost: "localhost:8123",
        httpHost: "0.0.0.0",
        httpPort: "8080",
        backendUrl: "https://abc.ngrok.app",
      }),
      {},
    );
  });
});

// #134: an .env made before API_INTERNAL_TOKEN existed passed --check, then
// apps/api refused to boot and apps/ai answered every call with 503.
describe("resolveInternalToken", () => {
  const make = () => "generated";

  it("generates one token for both apps when neither has one", () => {
    assert.deepEqual(
      resolveInternalToken({ api: "", ai: "", generate: make }),
      {
        value: "generated",
        writeApi: true,
        writeAi: true,
      },
    );
  });

  it("copies the API's token to the AI service", () => {
    assert.deepEqual(
      resolveInternalToken({ api: "tok", ai: "", generate: make }),
      { value: "tok", writeApi: false, writeAi: true },
    );
  });

  it("copies the AI service's token to the API", () => {
    assert.deepEqual(
      resolveInternalToken({ api: "", ai: "tok", generate: make }),
      { value: "tok", writeApi: true, writeAi: false },
    );
  });

  it("makes a mismatched AI token match the API's", () => {
    assert.deepEqual(
      resolveInternalToken({ api: "a", ai: "b", generate: make }),
      { value: "a", writeApi: false, writeAi: true },
    );
  });

  it("leaves matching tokens alone", () => {
    assert.deepEqual(
      resolveInternalToken({ api: "tok", ai: "tok", generate: make }),
      { value: "tok", writeApi: false, writeAi: false },
    );
  });
});

// apps/ai accepts only development, staging and production.
describe("normalizeAiEnv", () => {
  it("maps the old short names", () => {
    assert.equal(normalizeAiEnv("dev"), "development");
    assert.equal(normalizeAiEnv("prod"), "production");
    assert.equal(normalizeAiEnv("stage"), "staging");
  });

  it("falls back to development for anything else it does not accept", () => {
    assert.equal(normalizeAiEnv("local"), "development");
    assert.equal(normalizeAiEnv(""), "development");
  });

  it("leaves an accepted value alone", () => {
    assert.equal(normalizeAiEnv("staging"), null);
  });
});

describe("isEnvelopeKey", () => {
  it("accepts 32 bytes as 64 hex characters", () => {
    assert.equal(isEnvelopeKey("ab".repeat(32)), true);
  });

  it("rejects the 16-byte key older setups generated (#231)", () => {
    assert.equal(isEnvelopeKey("ab".repeat(16)), false);
  });

  it("rejects a value that is not hex", () => {
    assert.equal(isEnvelopeKey("z".repeat(64)), false);
  });
});

describe("resolvePostgresPassword", () => {
  const generate = () => "fresh123";
  const local = (pw) => `postgresql://postgres:${pw}@localhost:5432/eccho`;

  it("keeps a password already in the root .env", () => {
    assert.deepEqual(
      resolvePostgresPassword({
        current: "kept",
        databaseUrl: local("kept"),
        apiEnvIsNew: false,
        generate,
      }),
      { password: "kept", databaseUrl: local("kept") },
    );
  });

  it("reuses an existing install's local password, so its volume keeps working", () => {
    assert.deepEqual(
      resolvePostgresPassword({
        current: "",
        databaseUrl: local("password"),
        apiEnvIsNew: false,
        generate,
      }),
      { password: "password", databaseUrl: local("password") },
    );
  });

  it("generates one for a fresh install and writes it into DATABASE_URL", () => {
    assert.deepEqual(
      resolvePostgresPassword({
        current: "",
        databaseUrl: local("password"),
        apiEnvIsNew: true,
        generate,
      }),
      { password: "fresh123", databaseUrl: local("fresh123") },
    );
  });

  it("refuses to reuse a password that would break the compose URL", () => {
    for (const pw of ["p%2Fw", ""]) {
      const url = pw ? local(pw) : "postgresql://postgres@localhost:5432/eccho";
      assert.deepEqual(
        resolvePostgresPassword({
          current: "",
          databaseUrl: url,
          apiEnvIsNew: false,
          generate,
        }),
        { password: "", databaseUrl: url },
      );
    }
  });

  it("leaves a hosted DATABASE_URL alone", () => {
    const hosted = "postgresql://u:secret@ep-1.neon.tech/db?sslmode=require";
    assert.deepEqual(
      resolvePostgresPassword({
        current: "",
        databaseUrl: hosted,
        apiEnvIsNew: true,
        generate,
      }),
      { password: "fresh123", databaseUrl: hosted },
    );
  });
});
