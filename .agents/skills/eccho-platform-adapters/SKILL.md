---
name: eccho-platform-adapters
description: "Build or change an ecbot chat channel through the `apps/api` platform module (`PlatformAdapter`). Use for Messenger, Instagram, WhatsApp Business, Threads, Zalo OA, TikTok Shop, Shopee, Telegram, WeChat, KakaoTalk, the API channel, or the website widget: inbound webhooks, signature verification, event parsing, operator replies, sender profiles, channel OAuth, or adding a new channel."
metadata:
  internal: true
---

# ecbot Platform Adapters

Every channel ecbot talks on lives at `apps/api/src/modules/platform/` as a
single NestJS class extending the abstract `PlatformAdapter`, registered in
`PlatformAdapterRegistry` and keyed by `ENUM_ACCOUNT_TYPE`.

Twelve channels are registered today, in two groups:

- **Platform channels** — Messenger, Instagram, WhatsApp Business, Threads,
  Zalo OA, TikTok Shop, Shopee, Telegram, WeChat Official Account,
  KakaoTalk Channel. A third party pushes events to us and we call their API to reply.
  Inbound arrives through the shared webhook controller, except WeChat and
  KakaoTalk, which have their own routes (see below).
- **eccho-issued channels** — the API channel and the website widget. There is
  no third-party platform: ecbot issues the credential and owns both ends. They
  implement the same contract but their inbound arrives through their own
  controllers, not the webhook route (see "eccho-issued channels" below).

## Start by reading these files

Before writing code, open these in order.

1. `apps/api/src/modules/platform/adapters/platform-adapter.base.ts` — the
   contract. Read this first; it is a concrete abstract class with real
   behaviour (capability gating, `degrade()`, error surfacing), not a bare
   interface.
2. `apps/api/src/modules/platform/interfaces/platform-adapter.interface.ts` and
   `interfaces/message-model.ts` — `PlatformWebhookEvent`, `OutboundMessage`,
   `AdapterCapabilities`.
3. `apps/api/src/modules/platform/adapters/messenger/messenger.platform-adapter.ts` —
   the richest platform adapter. Use it as the template for an OAuth platform.
4. `apps/api/src/modules/platform/adapters/telegram/telegram.platform-adapter.ts` —
   the template for a platform with a manual credential instead of OAuth.
5. `apps/api/src/modules/platform/controllers/platform-webhook.public.controller.ts` —
   the unified `GET/POST /v1/webhooks/:platform` entry point.
6. `apps/api/src/modules/platform/platform.module.ts` — wiring. The
   `PLATFORM_ADAPTERS` array in `constants/platform-adapters.constant.ts` is
   the single source of truth for what is registered.
7. `apps/api/src/modules/platform/services/message-processor.service.ts` — the
   Turn pipeline every inbound event runs through.

For the outbound (operator → customer) flow, also read
`apps/api/src/modules/conversation/services/conversation-messaging.service.ts` —
it shows how the registry is consumed: `registry.get(account.type).sendMessage(...)`.

## Core concepts

- **`PlatformAdapter`** — one class per channel, extending the abstract base.
  The contract is **flat**, not namespaced: `type`, `capabilities`, `oauth`,
  `verifyChallenge`, `verifySignature`, `parse`, `fetchSenderProfile`, and the
  protected `doSend` hook. Optional hooks: `doEdit`, `doDelete`, `doReact`,
  `doTyping`, `doMarkRead`, `fetchConversations`, `fetchMessages`, `reconcile`.

- **Call `sendMessage`, implement `doSend`.** The base class's public methods
  are concrete: they check `this.capabilities`, run `degrade()` (card → text,
  drop unsupported buttons, fold quick replies into text) and only then call
  your protected hook. Never override `sendMessage` — declare capabilities
  honestly and let `degrade()` do its job.

- **Reply shape (`capabilities.reply`, required)** — how a bot reply reaches
  the customer, decided per channel: `audience` (`public` when anyone can
  read it, like a Threads comment), `maxChars` (what one message safely holds,
  as the model is told: keep it under a byte cap, Instagram's 1000 bytes is
  `700`; `null` for no practical limit) and `chainedParts` (set only when a
  longer answer must chain into replies). apps/api sends it with every turn
  (`replyChannel()` in `utils/reply-channel.util.ts`), apps/ai turns it into
  the `<channel>` note (`apps/ai/.../prompts/channel.py`, add the slug's
  display name to `NAMES`), and `StreamingDelivery` reads it: without
  `chainedParts` each paragraph goes as its own message; with it the reply
  reaches `doSend` whole and the adapter splits it with `splitReply()`
  (`utils/split-reply.util.ts`). Never hard-cut a reply in `doSend` when the
  shape can avoid it. A chained channel sends nothing until the reply (or the
  text before a tool call) is complete, so a newer customer message that
  arrives meanwhile supersedes the whole draft and the next turn answers both.
  A byte-counting cap (Instagram) gets a character budget low enough for
  ordinary text; `doSend` still enforces the real cap. `test/modules/platform/adapter-reply-shape.spec.ts`
  fails for any registered adapter that leaves it unset or out of range.

- **`PlatformAdapterRegistry`** — injectable map keyed by `ENUM_ACCOUNT_TYPE`,
  built from each adapter's own `.type`. Resolve with `registry.get(account.type)`;
  throws `UnsupportedPlatformException` when nothing is registered.

- **`PlatformWebhookEvent`** — the normalized shape `parse()` produces:
  `kind`, `accountKey`, `senderId`, `recipientId`, `externalMessageId?`,
  `text?`, `timestamp`, `raw`, plus optional `action` / `attachments` /
  `reaction`. **`accountKey` must equal the stored `account.externalId`** —
  that is how `MessageProcessorService` resolves the account.

- **Durability and dedupe** — the webhook controller enqueues every event via
  `InboundInboxService.accept()` **before** it ACKs (receipt-before-ACK,
  ADR-0008). That creates a Cloud Task on the `inbound-event` queue named
  after a hash of `platform` + `inboundDedupeKey(event)`, so Cloud Tasks
  rejects a redelivery within ~1h. The 26h Redis claim
  (`InboundEventDedupeService`) inside `MessageProcessorService.process()`
  covers longer windows and every ingress path. `inboundDedupeKey` is the
  event's `dedupeKey`, else its `externalMessageId`: set `dedupeKey` when the
  platform's ids are not unique (Telegram numbers messages per chat). Give a
  reaction event its own key, never the reacted message's id, which that
  message already claimed. Events with no key are dropped as unde-dupable.

- **Slug → type map** — `apps/api/src/modules/platform/constants/platform-slug.constant.ts`
  resolves a URL slug (`messenger`, `zalo`, `instagram`, `whatsapp`, `threads`, `tiktok`,
  `shopee`, `telegram`, `api`, `website`) to an `ENUM_ACCOUNT_TYPE`. Add an entry when
  adding a channel.

- **Raw body** — `main.ts` sets `rawBody: true` so HMAC verification runs
  against the exact bytes the provider sent. Always verify `req.rawBody`, never
  re-stringified JSON.

- **Tokens** — stored envelope-encrypted in `AccountEntity.accessToken`. Call
  `AccountService.decryptToken(account.accessToken)` before use. See
  `TelegramPlatformAdapter.token()`.

- **WeChat and KakaoTalk have their own routes** — `/webhooks/wechat/:appId`
  (AES safe mode, answer `success`) and `/webhooks/kakao/:accountKey/:secret`
  (answer `useCallback` within 5 s). Kakao's reply is one POST to a one-use
  callback URL, so its adapter sets `reply.singleMessage` and the delivery
  joins every segment into one send. See `docs/platforms.md`.

- **Threads has no DMs** — inbound is the `replies` and `mentions` webhook
  fields, and the webhook carries no author id, so `senderId` is the author's
  username. `doSend` publishes a reply to that author's latest stored inbound
  post (`MessageRepository.findLatestInboundBySender`), split into at most 3
  parts of 500, each part replying to the one before; our own replies under
  our posts come back on the webhook and `parse` drops them.

- **`AccountEntity.config`** — a nullable jsonb column carrying per-channel
  settings for the eccho-issued channels only (`{callbackUrl, signingSecret}`
  for the API channel, `{allowedOrigins, theme}` for the widget). Narrow it with
  the guards in `apps/api/src/modules/account/interfaces/account-config.interface.ts`;
  do not read it generically.

## When to do what

| User intent                                         | What to build / where to edit                                                                                                                                                                                                                                                                          |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Add a new chat platform                             | New adapter in `adapters/<platform>/`, add to `PLATFORM_ADAPTERS` in `constants/platform-adapters.constant.ts`, add the slug to `platform-slug.constant.ts`, add the `ENUM_ACCOUNT_TYPE` value **and a migration** widening the `accounts_type_check` and `contact_points_platform_check` constraints. |
| Send a message from the app to a customer           | Don't call providers directly — `ConversationMessagingService.sendOperatorReply`, or `registry.get(account.type).sendMessage(...)`.                                                                                                                                                                    |
| Register a new inbound webhook URL                  | Usually unnecessary: `POST /v1/webhooks/:platform` already handles it. Add a dedicated route **only** when the payload doesn't identify the target account (the Telegram `POST /webhooks/telegram/:botId` precedent).                                                                                  |
| Fetch conversation history from the provider        | `adapter.fetchConversations` + `fetchMessages` (both optional).                                                                                                                                                                                                                                        |
| Look up a customer's profile                        | `adapter.fetchSenderProfile`.                                                                                                                                                                                                                                                                          |
| Refresh tokens / get the page/OA/shop's own profile | `adapter.oauth.refresh` / `adapter.oauth.getOwnerProfile`. Note the **account-linking** flow is a separate interface — `IOAuthPlatformService` under `apps/api/src/common/<platform>/`, dispatched by `OAuthPlatformFactory`. Adding a linkable platform means touching both.                          |
| Auto-reply to inbound messages (LLM, handoff)       | NOT in the adapter. `MessageProcessorService` → `MessageDebounceService` (3s burst window) → `ReplyGenerationService` → `StreamingDelivery` → `adapter.sendMessage`.                                                                                                                                   |
| Let a third party send/receive over REST            | That is the **API channel** — it already exists. See below.                                                                                                                                                                                                                                            |
| Embed a chat widget on a customer's site            | That is the **website widget** — it already exists. See below.                                                                                                                                                                                                                                         |

## eccho-issued channels

Two channels have no external platform behind them, so parts of the contract
are inert by design, and they authenticate differently on purpose: the **API
channel** is a third party's server holding the channel's own signing secret
(shown once at create/rotate, ADR-0027) on the `/client` prefix; the **website widget** is a public
surface (`/public/widget/:key`, the key is `account.externalId` and ships in
the embed snippet) whose domain allowlist is enforced by the Worker's CSP
`frame-ancestors`, with Turnstile plus a per-visitor Redis budget for abuse
control. Keep the two contracts distinct.

- **API channel** (`ENUM_ACCOUNT_TYPE.API_CHANNEL`, slug `api`). Inbound is
  `POST /v1/client/channels/api/messages`, authenticated by `ApiChannelGuard`
  (`Authorization: Bearer <signingSecret>`, or a workspace `ClientCredential` in
  `x-api-key`); the workspace comes from whichever was sent, never the URL. Outbound POSTs the reply to `account.config.callbackUrl`, HMAC-signed
  with `x-eccho-signature`, retried through `API_CHANNEL_CALLBACK_QUEUE`.

- **Website widget** (`ENUM_ACCOUNT_TYPE.WEBSITE_WIDGET`, slug `website`).
  Inbound is `POST /v1/public/widget/:key/messages`, and the reply streams back
  on that same request as SSE via `WidgetChatService` — it deliberately bypasses
  the queue and debounce, which exist for platform-pushed webhooks. `doSend` is
  a no-op: there is no push transport, so an operator's reply is delivered by
  the visitor's poll of `GET /v1/public/widget/:key/messages?after=`.

**Both return `false` from `verifySignature`, on purpose.** Their slugs are
registered, which also exposes them on the unauthenticated
`POST /v1/webhooks/:platform` route. Returning anything else there would turn
that route into a free message-injection endpoint. Do not "fix" this.

## Implementing a new platform adapter

Copy the closest existing adapter rather than starting blank:

- OAuth platform with HMAC webhooks: `adapters/zalo/zalo.platform-adapter.ts` (smallest) or `adapters/messenger/messenger.platform-adapter.ts` (richest).
- Manual credential instead of OAuth: `adapters/telegram/telegram.platform-adapter.ts`.

While filling it in:

- Declare `capabilities` honestly; `degrade()` downgrades anything set to `false`.
- Declare `capabilities.reply` from the provider's documented text limit (count bytes, emoji or characters the way the provider does) and whether replies are public. A public channel with a short cap gets `chainedParts` and a `doSend` that chains each part as a reply to the previous one (copy Threads).
- `verifySignature` hashes both sides to a fixed length before `timingSafeEqual` (it throws on a length mismatch, which leaks the expected length). Copy the Messenger or Zalo implementation.
- `parse()` sets `accountKey` to the stored `account.externalId`.
- On a provider HTTP error in `doSend`, call `this.rethrowPlatformError(err, '<platform> sendMessage')` so the provider's reason reaches the logs.

Then add the class to `PLATFORM_ADAPTERS` in `constants/platform-adapters.constant.ts` (`platform.module.ts` wires that list); the `PLATFORM_ADAPTER` factory and `PlatformAdapterRegistry.onModuleInit` pick it up from there.

## Provider quick reference

| Platform              | Signature header                                   | Algorithm                                                 | GET challenge         | Outbound endpoint                                                                                                   |
| --------------------- | -------------------------------------------------- | --------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Messenger / Instagram | `x-hub-signature-256`                              | `HMAC-SHA256(rawBody, appSecret)`                         | yes (`hub.challenge`) | `https://graph.facebook.com/<v>/me/messages`                                                                        |
| Zalo OA               | `x-zevent-signature`                               | `mac=HMAC-SHA256(rawBody, appSecret)`                     | no                    | `https://openapi.zalo.me/v3.0/oa/message/cs`                                                                        |
| TikTok Shop           | `x-tts-signature`                                  | `HMAC-SHA256(app_key + timestamp + body, appSecret)`      | no                    | TikTok Customer Service API                                                                                         |
| Shopee                | `authorization`                                    | `HMAC-SHA256(partner_id + path + timestamp, partner_key)` | no                    | Shopee Open Platform Chat API                                                                                       |
| WhatsApp Business     | `x-hub-signature-256` (same Meta app as Messenger) | `HMAC-SHA256(rawBody, appSecret)`                         | yes (`hub.challenge`) | `https://graph.facebook.com/<v>/<phone_number_id>/messages`                                                         |
| Threads               | `x-hub-signature-256`                              | `HMAC-SHA256(rawBody, threadsAppSecret)`                  | yes (`hub.challenge`) | `https://graph.threads.net/v1.0/<user_id>/threads` + `/threads_publish`, `reply_to_id` = the customer's latest post |
| Telegram              | `x-telegram-bot-api-secret-token`                  | shared secret, compared timing-safe                       | no                    | `https://api.telegram.org/bot<token>/sendMessage`                                                                   |
| WeChat OA             | `msg_signature` query                              | `SHA1(sorted token, timestamp, nonce, Encrypt)`, AES body | yes (`echostr`)       | `https://api.weixin.qq.com/cgi-bin/message/custom/send`                                                             |
| KakaoTalk Channel     | — (secret in the skill URL path)                   | secret compared timing-safe                               | no                    | the request's one-use `callbackUrl` (5 min)                                                                         |
| API channel           | — (`ApiChannelGuard` on `/client`)                 | n/a — `verifySignature` returns false                     | no                    | the account's own `config.callbackUrl`                                                                              |
| Website widget        | — (widget key + Turnstile on `/public`)            | n/a — `verifySignature` returns false                     | no                    | none; delivery is the visitor's poll                                                                                |

## What's intentionally out of scope for adapters

Adapters are HTTP clients with normalization on top. Do **not** put any of the
following inside one:

- DB writes (`MessageRepository`, `ConversationService` own those).
- Handoff detection, LLM calls, Cloud Tasks queueing.
- Controller or routing logic.

`MessageProcessorService` coordinates persistence, handoff and reply generation.

## Verification checklist before claiming a new channel is done

1. `pnpm -F api exec tsc --noEmit` — your adapter typechecks.
2. `npx jest --config test/jest.json <platform>-adapter` from `apps/api` — unit
   tests for `verifySignature`, `parse` and `doSend` pass.
3. GET handshake (Meta-style platforms only):
   `curl "https://<host>/v1/webhooks/<slug>?hub.mode=subscribe&hub.verify_token=…&hub.challenge=ping"` → `ping`.
4. POST a captured payload with a valid signature → `200 EVENT_RECEIVED`, and a
   Cloud Task lands on the `inbound-event` queue (local: the emulator).
5. POST the same payload again → no second Turn (the task name and the
   Redis claim both dedupe it).
6. POST with a tampered body → 403.
7. The account has a `chatbot` attached — `MessageProcessorService` silently
   no-ops without one, which is the most common "nothing happens" trap.
8. `npx jest --config test/jest.json adapter-reply-shape` passes with the new
   adapter listed, and the `<channel>` note reads right for its slug.
9. Operator outbound: send via
   `POST /v1/workspace/:w/conversations/:id/messages` on a conversation whose
   `account.type` is yours. `messages` should go `PENDING → SENT` with the
   provider's `externalId`.

If any of those fail, fix the adapter — don't bypass the registry or the
controller.
