// src/env.ts parses process.env at module load, as Workers expose vars
// there (nodejs_compat_populate_process_env). Set them before any spec
// imports src/index.ts.
process.env.BEARER_KEY = "11".repeat(32);
process.env.ALLOWED_REDIRECT_ORIGINS =
  "https://app.test, http://localhost:5173";
