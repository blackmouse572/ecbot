# eccho-edge

A front server to handle thousands of message inbound webhooks sequentially
to make sure the api service do not flood. It is a **dumb receipt**: no
signature verification or payload parsing happens here — it forwards the raw
request to `apps/api` (falling back to the queue) and ACKs only once one of
the two holds the message, so a platform gets a 200 only after the event is
safe and retries with a 503 when neither worked. Verification and parsing run
downstream in `apps/api` (see References).

## Routes

| Method | Path                        | Behavior                                                                                                                                    |
| ------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/health`                   | Liveness check                                                                                                                              |
| GET    | `/robots.txt`               | `Disallow: /` for every crawler (see Bots & crawlers)                                                                                       |
| GET    | `/webhooks/:platform`       | Meta `hub.challenge` verification (Messenger, WhatsApp, Instagram, Threads), checked locally (see Env / bindings); 404 for every other slug |
| POST   | `/webhooks/telegram/:botId` | Telegram (botId comes from the URL, not the payload)                                                                                        |
| POST   | `/webhooks/:platform`       | Every other platform (slug-based)                                                                                                           |

## Webhook configuration per platform

### Which callback URL goes where

Meta configures one callback URL per app product, and the four are not
interchangeable: each product signs with its own app secret, and a product
pointed at another product's slug has its events dropped, not misread — the
Messenger adapter logs a warning naming the slug to use instead (see
`apps/api/src/modules/platform/adapters/messenger/`).

| Meta app product | Callback URL in the dashboard                                                        | Signature key          |
| ---------------- | ------------------------------------------------------------------------------------ | ---------------------- |
| Messenger        | `https://edge.ecbot.dev/webhooks/messenger` (`/webhooks/facebook` is the same route) | `FACEBOOK_APP_SECRET`  |
| WhatsApp         | `https://edge.ecbot.dev/webhooks/whatsapp`                                           | `FACEBOOK_APP_SECRET`  |
| Instagram        | `https://edge.ecbot.dev/webhooks/instagram`                                          | `INSTAGRAM_APP_SECRET` |
| Threads          | `https://edge.ecbot.dev/webhooks/threads`                                            | `THREADS_APP_SECRET`   |

Messenger and WhatsApp run on one Meta app; Instagram has its own app, and
Threads runs on a separate Threads app (`THREADS_APP_ID` / `THREADS_APP_SECRET`).
The only thing all four share is the handshake token: `FACEBOOK_WEBHOOK_SECRET`
is the `hub.verify_token` for every one of them.

### Facebook Messenger

- Slug: `messenger` (`facebook` also accepted)
- Path: `POST /webhooks/messenger`
- **GET challenge required at setup** — Meta calls the webhook URL with
  `hub.mode=subscribe&hub.verify_token=...&hub.challenge=...` once, before
  it will send any POST events. This worker verifies the handshake itself
  (`GET /webhooks/messenger`, `GET /webhooks/facebook`), comparing the token
  against its own local config (see Env / bindings) — no round-trip to
  apps/api needed.
- Signature: header `x-hub-signature-256`, `sha256=<hex>` HMAC over the raw
  body, keyed with `FACEBOOK_APP_SECRET` (apps/api env — POST events are
  still verified downstream in apps/api, not here).

### WhatsApp Business

- Slug: `whatsapp`
- Path: `POST /webhooks/whatsapp`
- GET challenge: same Meta handshake as Messenger (`GET /webhooks/whatsapp`),
  checked against the same `FACEBOOK_WEBHOOK_SECRET`. Messenger and WhatsApp
  share one Meta app.
- Signature: same `x-hub-signature-256` HMAC keyed with `FACEBOOK_APP_SECRET`,
  verified in apps/api.
- The callback URL is set by hand in the Meta app dashboard (WhatsApp >
  Configuration). Point it at this worker's `/webhooks/whatsapp`.

### Threads

- Slug: `threads`
- Path: `POST /webhooks/threads`
- GET challenge: same Meta handshake as Messenger (`GET /webhooks/threads`),
  checked against the same `FACEBOOK_WEBHOOK_SECRET`.
- Signature: `x-hub-signature-256` HMAC keyed with `THREADS_APP_SECRET` (the
  Threads use case has its own app secret), verified in apps/api.
- The callback URL is set by hand in the Meta app dashboard (Threads use case >
  Webhooks), subscribed to the `replies` and `mentions` fields. Point it at
  this worker's `/webhooks/threads`.

### Telegram

- Path: `POST /webhooks/telegram/:botId`. Telegram payloads don't carry the
  bot's own id, so it rides in the URL and apps/api uses it as the account key.
- No GET challenge.
- Signature: header `x-telegram-bot-api-secret-token`, compared in apps/api
  against `TELEGRAM_WEBHOOK_SECRET_TOKEN`.
- apps/api registers the URL itself with `setWebhook` when a bot is linked.
  Set `TELEGRAM_WEBHOOK_URL=https://<this worker>/webhooks/telegram` on apps/api
  to register bots here; without it, bots post to apps/api directly. Only bots
  linked (or re-linked) after the change move to this worker.

### Zalo OA

- Slug: `zalo`
- Path: `POST /webhooks/zalo`
- No GET challenge — Zalo has no verification handshake, so it's safe to
  register this worker's URL directly.
- Signature: header `x-zevent-signature`, `mac=<sha256hex>` of
  `appId + rawBody + timestamp + OASecretKey`, keyed with `ZALO_APP_ID` /
  `ZALO_APP_SECRET` (apps/api env). `timestamp` is read from the payload
  itself; requests older than 5 minutes are rejected.

### TikTok Shop

- Slug: `tiktok`
- Path: `POST /webhooks/tiktok`
- No GET challenge.
- **Adapter is a stub**: `TiktokPlatformAdapter` has no real
  `verifySignature`/`parse` yet. apps/api answers `{ processed: 0 }` for its
  events, so they are acknowledged and dropped (not retried) until the adapter
  is implemented. Safe to point the URL here ahead of time.
- Planned: header `x-tts-signature`, HMAC-SHA256 of `app_key + timestamp + body`,
  keyed with `TIKTOK_APP_SECRET`.

### Shopee

- Slug: `shopee`
- Path: `POST /webhooks/shopee`
- No GET challenge.
- **Adapter is a stub**: same as TikTok, `ShopeePlatformAdapter` events are
  acknowledged and dropped until the adapter is implemented.
- Planned: header `authorization`, HMAC-SHA256 of `partner_id + path + timestamp`,
  keyed with `SHOPEE_PARTNER_KEY`.

### Instagram

- Slug: `instagram`
- Path: `POST /webhooks/instagram`
- GET challenge: same Meta handshake as Messenger (`GET /webhooks/instagram`),
  checked against the same `FACEBOOK_WEBHOOK_SECRET`.
- Signature: `x-hub-signature-256` HMAC keyed with `INSTAGRAM_APP_SECRET`
  (the Instagram app secret, not the Facebook one), verified in apps/api.
- The callback URL is set by hand in the Meta app dashboard (Instagram >
  API setup with Instagram login > Configure webhooks). Point it at this
  worker's `/webhooks/instagram`.

## Adding a GET challenge for another platform

GET-challenge verification lives in `src/platforms/`, one file per platform,
behind a shared `ChallengeVerifier` interface (`src/platforms/challenge-verifier.ts`)
so the route in `index.ts` never needs to change:

```ts
export interface ChallengeVerifier {
  readonly slugs: readonly string[]; // e.g. ["messenger", "facebook"]
  verify(url: URL): Response;
}
```

`src/platforms/facebook.ts` is the reference implementation. To add another
platform (e.g. once Zalo/TikTok/Shopee grow a real GET handshake):

1. Create `src/platforms/<platform>.ts` exporting a `ChallengeVerifier`.
   Import `{ env }` from `../env` directly if it needs config.
2. Register it in `src/platforms/registry.ts`'s `verifiers` array.
3. Add any required var to the schema in `src/env.ts` (and `.env.example`).

## Bots & crawlers

This worker only serves API/webhook traffic — nothing here is meant to be
indexed. `robots.txt` disallows everything, and every response carries
`X-Robots-Tag: noindex, nofollow` for crawlers that fetch before checking
`robots.txt`.

**Do not** enable Cloudflare Bot Fight Mode / Super Bot Fight Mode (or any
bot-score challenge) on this domain without excluding `/webhooks/*` first —
Meta, Zalo, and Telegram's webhook senders are themselves unverified bots by
Cloudflare's classification, and a blanket challenge would block real
platform traffic, not just scanners. Rate limiting / WAF managed rules are
fine to add at the zone level (Cloudflare Dashboard, not this repo) as long
as `/webhooks/*` stays scoped to genuine abuse (e.g. volume from a single IP
far beyond a legit platform's pattern), not bot classification.

## Env / bindings

`wrangler.json` declares the two Cloudflare resource bindings —
`INBOUND_QUEUE`, `CONVERSATION_DO` — accessed via `c.env`.

Everything else (`SERVER_URL`, `SERVER_API_KEY`, `INTERNAL_SECRET`,
`FACEBOOK_WEBHOOK_SECRET`) is plain config, read from `process.env` (see
`.env.example` for local dev, `wrangler secret put <NAME>` for deployed
environments) and validated once at module load by `src/env.ts` with
[valibot](https://valibot.dev) — a missing, empty, or invalid value crashes
the Worker before it serves a single request, instead of failing per-request
deep in a handler. Add a new required var to both the schema in `src/env.ts`
and `.env.example`.

`FACEBOOK_WEBHOOK_SECRET` is duplicated in both `apps/api`'s env and this
worker's — **rotate both together**, they must match exactly.

`wrangler.json`'s `secrets.required` lists the three secrets above — `wrangler
deploy`/`versions upload` validate they're already set on the Worker before
uploading, failing fast with a clear message instead of the harder-to-read
crash from `src/env.ts`'s module-load check. `wrangler.json`'s `routes` pins
the Custom Domain (`edge.ecbot.dev`) — it lives outside `wrangler.json` on
the Dashboard otherwise, and a deploy would silently detach it.

## Commands

```bash
pnpm --filter edge dev      # wrangler dev --env-file .env
pnpm --filter edge test     # vitest run
pnpm --filter edge deploy   # wrangler deploy
```

## References

- [`apps/api/docs/platforms.md`](../api/docs/platforms.md) — the platform
  adapter contract, and `apps/api`'s synchronous webhook alternative
- `PlatformWebhookPublicController` (apps/api) — synchronous verify+receive
  alternative to this worker's queue-based flow
- `PocSystemController.inbound` (apps/api) — the endpoint this worker's
  queue consumer posts each message to
