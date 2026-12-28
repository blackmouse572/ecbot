# Self-hosting Ecbot

Run the whole platform on one server with Docker Compose: Postgres with pgvector, Redis, file storage, the API, the AI service, and Caddy serving the app with automatic HTTPS.

## Requirements

- A Linux server with Docker and the Compose plugin. Plan for 2 CPUs and at least 4 GB of RAM, because the AI service loads a reranking model.
- Node 20+ and pnpm 9 on the machine where you run `pnpm setup:local` (it can be the server).
- A domain whose DNS points at the server, with ports 80 and 443 open. Caddy gets a Let's Encrypt certificate for it on first start.
- An API key from one AI provider: OpenRouter, Claude, OpenAI, Google AI, Cloudflare AI, AWS Bedrock, or any service that follows the OpenAI standard. You add it on the setup page. OpenRouter is the only one that also runs knowledge search by meaning; without it, search works by keyword.
- A [Resend](https://resend.com) key and a verified sender, for invitations, password resets and sign-up codes. The setup page creates your own first account without it (see below).

## Install

```bash
git clone https://github.com/blackmouse572/ecbot.git
cd ecbot
pnpm install
pnpm setup:local
```

`pnpm setup:local` writes the `.env` files, generates the JWT keys, and creates a random `POSTGRES_PASSWORD` and storage keys in the root `.env`. It prompts for `OPENROUTER_API_KEY` (press Enter to skip it and add a provider on the setup page instead) and, if you say yes to the optional integrations, for email and channel credentials. [Installation](../apps/api/docs/installation.md) lists everything it sets.

Then set your public URL in the root `.env`:

```bash
SITE_URL=https://chat.example.com
```

and, in `apps/api/.env`:

| Variable                  | Value                                                                           |
| ------------------------- | ------------------------------------------------------------------------------- |
| `APP_ENV`                 | `production`. Turns off Swagger and the demo seed.                              |
| `RESEND_API_KEY`          | Your Resend key.                                                                |
| `EMAIL_FROM`              | A sender on a domain you verified in Resend, such as `Ecbot <bot@example.com>`. |
| `EMAIL_FROM_NOTIFICATION` | Optional sender for alerts and billing. Empty: `EMAIL_FROM`.                    |

Start everything:

```bash
docker compose --profile full up -d --build
```

The `migrate` service creates the schema and adds the countries, roles and API keys the API needs, then the API starts. Its log prints a few generated API keys once; nothing needs them later, so you can ignore them.

Open your `SITE_URL`. A new server shows a setup page: enter your name, email and password to create the first account (verified, with the superadmin role), and choose whether other people may sign up. The page closes as soon as that account exists, so open it right after the stack starts. With sign-up off, only people you invite can create an account; change it later in Settings › This server.

The next step, **Connect AI**, asks for at least one AI provider. **Continue** unlocks once your providers can do every text job (replies, tags, guardrail, drafts). Later, add providers or pick a model per job in Settings › This server › AI.

From the command line instead, `docker compose --profile full run --rm migrate nestjs-command user:create --email you@example.com` creates the same account and prints a generated password. Leave `pnpm db:seed` out of a public install: it creates demo accounts with well-known passwords.

To try it on your own machine first, keep `SITE_URL=http://localhost`. Caddy then serves plain HTTP on port 80.

## What runs where

Only Caddy (the `app` service) listens on the network, on ports 80 and 443. It serves the app, proxies `/api` to the API and `/ecbot-public` and `/ecbot-private` to file storage, so the app, the API, uploads and platform webhooks share one origin. Postgres, Redis, storage, the API, the AI service, the JWKS server and the Cloud Tasks emulator are bound to `127.0.0.1`, so only the server itself can reach them.

| Variable                                   | Where           | Notes                                                                                                                                                                                     |
| ------------------------------------------ | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SITE_URL`                                 | root `.env`     | Public URL. Compose passes it to the API as `HOME_URL`, `API_BACKEND_URL` and CORS origin.                                                                                                |
| `POSTGRES_PASSWORD`                        | root `.env`     | Postgres reads it only when the volume is first created. To change it later, run `ALTER USER postgres PASSWORD '...'` too, and use only letters and digits: it goes into a URL unencoded. |
| `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY` | root `.env`     | Keys of the bundled file storage. `pnpm setup:local` fills them; the API and the AI service get them from Compose.                                                                        |
| `OPENROUTER_API_KEY`                       | `apps/ai/.env`  | Optional. Shows as a fixed provider in Settings › This server › AI. Embeddings (search by meaning) need OpenRouter, from here or added in the app.                                        |
| `SECRET_KEY`                               | `apps/api/.env` | Encrypts the AI provider keys saved in the database. `pnpm setup:local` generates it. Never change it once keys are saved.                                                                |
| Channel credentials                        | `apps/api/.env` | Facebook, Instagram and Zalo need your own approved app. Telegram, the website widget and the REST API channel need nothing.                                                              |
| OAuth redirect URIs                        | set by Compose  | `${SITE_URL}/auth/facebook/callback`, `/auth/instagram/callback` and `/auth/zalo/callback`. Add them to each platform app.                                                                |

## File storage

Uploads (photos in chats, knowledge files, avatars) go to the `storage` service, an S3-compatible gateway ([VersityGW](https://github.com/versity/versitygw)) that keeps them as plain files in the `storage_data` volume, one folder per bucket. Private files are served only through short-lived signed links.

To use your own S3, R2 or MinIO instead, set the same `AWS_S3_*` and `MINIO_*` variables in a `docker-compose.override.yml`, as shown under [Upgrade](#upgrade). `apps/api/.env.example` and `apps/ai/.env.example` describe them.

## Channels and webhooks

Point platform webhooks at `https://<your domain>/api/...`. Telegram registers its webhook itself from `SITE_URL` when you connect a bot. The optional `edge` Cloudflare Worker is not needed.

## Upgrade

```bash
git pull
docker compose --profile full up -d --build
```

`migrate` applies the new migrations before the new API starts. Back up first.

Upgrading an install that already uses its own S3 or R2 bucket from `apps/api/.env`: `docker-compose.yml` now points the API and the AI service at the bundled storage, and its values win over `.env`. Before you pull, put your own values in a `docker-compose.override.yml` next to it (Compose reads it on its own, and its values win over the main file):

```yaml
services:
  apis:
    environment:
      AWS_S3_PUBLIC_BUCKET: your-public-bucket
      AWS_S3_PUBLIC_ENDPOINT: https://<account>.r2.cloudflarestorage.com
      STORAGE_URL: ""
      # ...every AWS_S3_* line the main file sets, for both buckets
  ai:
    environment:
      MINIO_ENDPOINT: <account>.r2.cloudflarestorage.com
      MINIO_SECURE: "true"
      # ...and MINIO_ACCESS_KEY, MINIO_SECRET_KEY
```

## Backup and restore

```bash
docker compose exec database pg_dump -U postgres -Fc eccho > ecbot-$(date +%F).dump
docker compose exec -T database pg_restore -U postgres -d eccho --clean < ecbot-2026-10-26.dump
```

Copy the uploaded files from the storage volume too:

```bash
docker compose cp storage:/data ./storage-$(date +%F)
```

Also keep a copy of `apps/api/keys/` and the three `.env` files. Without `OAUTH_TOKEN_ENCRYPT_KEY`, saved channel credentials can't be decrypted, and without `SECRET_KEY`, saved AI provider keys can't.

## Known limits

- Background jobs (incoming messages, follow-ups, knowledge processing) run through the Cloud Tasks emulator, which keeps its queue in memory. Jobs still waiting when it restarts are lost.
- With `SITE_URL=http://localhost`, the AI service can't open photos customers send, because it fetches them by the public URL. It works once `SITE_URL` is a real domain.
- The website widget's allowed sites are checked by the API, but this setup doesn't send the `frame-ancestors` header that makes the browser refuse to show the widget on other sites. The hosted version sends it from a Cloudflare Worker.
