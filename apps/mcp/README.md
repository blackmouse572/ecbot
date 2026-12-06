# Ecbot MCP Server

A Cloudflare Worker that lets an MCP client (Claude Code, Codex, Cursor, ...)
work with an Ecbot workspace. Users sign in with OAuth, or send a client
credential. Either way every tool calls the `/client` surface of `apps/api`
with a client credential through `@repo/client`, and `apps/api` checks it and
scopes everything to its workspace.

Not to be confused with MCP **Tools** in `apps/api`, where Ecbot is the MCP
client of other servers (see `CONTEXT.md`).

## Tools

Each tool calls one route under `/api/v1/client` and needs the same
permission as the matching route in the app. `tools/list` shows a key only
the tools its creator holds that permission for (see [Auth](#auth)).

The kind sets the tool's annotations (`src/tools/shared.ts`), which clients
use to decide what to confirm with the user: **reads** change nothing,
**adds** only add, **switches** flip something reversible, **overwrites**
replace data, **deletes** remove it.

| Area          | Tool                                                                         | Permission              | Kind       |
| ------------- | ---------------------------------------------------------------------------- | ----------------------- | ---------- |
| Chatbots      | `list_chatbots`, `get_chatbot`, `list_chatbot_models`                        | chatbot read            | reads      |
|               | `test_chatbot` (also `openWorldHint`: the chatbot's own Tools run)           | chatbot read            | adds       |
|               | `create_chatbot`                                                             | chatbot create          | adds       |
|               | `update_chatbot` (also chatbot read to change `profile`, `type` or language) | chatbot update          | overwrites |
|               | `activate_chatbot`, `deactivate_chatbot`                                     | chatbot update          | switches   |
|               | `delete_chatbot` (update, as in the app)                                     | chatbot update          | deletes    |
| Conversations | `list_conversations`, `get_conversation`, `list_conversation_messages`       | chatbot read            | reads      |
|               | `reply_to_conversation` (also `openWorldHint`: the customer sees it at once) | chatbot update          | adds       |
|               | `set_conversation_bot`, `set_conversation_status`                            | chatbot update          | switches   |
| Knowledge     | `list_knowledge_bases`, `list_knowledge_items`, `get_knowledge_item`         | knowledge read          | reads      |
|               | `list_chatbot_knowledge`                                                     | knowledge read          | reads      |
|               | `create_knowledge_item`                                                      | knowledge create        | adds       |
|               | `get_knowledge_upload_url`, `link_knowledge_to_chatbot`                      | knowledge create        | adds       |
|               | `update_knowledge_base`, `update_knowledge_item`                             | knowledge update        | overwrites |
|               | `process_knowledge_item`                                                     | knowledge update        | switches   |
|               | `delete_knowledge_item`, `unlink_knowledge_from_chatbot`                     | knowledge delete        | deletes    |
| Customers     | `list_customers`, `get_customer`, `list_customer_tags`, `get_customer_tags`  | customer read           | reads      |
|               | `create_customer_tag`                                                        | customer create         | adds       |
|               | `update_customer`, `update_customer_tag`                                     | customer update         | overwrites |
|               | `tag_customer`, `untag_customer`                                             | customer update         | switches   |
|               | `delete_customer_tag`                                                        | customer delete         | deletes    |
| Tools         | `list_workspace_tools`, `get_workspace_tool`, `list_chatbot_tools`           | tool read               | reads      |
|               | `create_http_tool`, `create_mcp_tool`                                        | tool create             | adds       |
|               | `update_workspace_tool`                                                      | tool update             | overwrites |
|               | `enable_chatbot_tool`, `disable_chatbot_tool`                                | tool update             | switches   |
|               | `delete_workspace_tool`                                                      | tool delete             | deletes    |
| Skills        | `list_skills`, `get_skill`, `list_chatbot_skills`                            | skill read              | reads      |
|               | `create_skill`, `clone_skill_template`                                       | skill create            | adds       |
|               | `update_skill`                                                               | skill update            | overwrites |
|               | `attach_skill`, `detach_skill`                                               | skill update            | switches   |
|               | `delete_skill`                                                               | skill delete            | deletes    |
| Channels      | `list_accounts`, `get_account`                                               | account read            | reads      |
|               | `create_api_channel`, `create_website_widget`, `connect_telegram_bot`        | account create          | adds       |
|               | `get_channel_connect_link` (a link to the app; changes nothing itself)       | account create          | reads      |
|               | `link_account_to_chatbot`, `unlink_account_from_chatbot`                     | chatbot update          | switches   |
| Marketing     | `get_marketing_overview`, `preview_marketing_audience`                       | marketing read          | reads      |
|               | `list_marketing_audience_customers`, `list_marketing_audiences`              | marketing read          | reads      |
|               | `list_marketing_sends`, `get_marketing_send`, `list_marketing_send_replies`  | marketing read          | reads      |
|               | `list_marketing_posts`, `get_marketing_post`                                 | marketing read          | reads      |
|               | `get_marketing_settings`, `get_post_suggest_settings`                        | marketing read          | reads      |
|               | `create_marketing_audience`, `draft_marketing_send_text`                     | marketing create        | adds       |
|               | `write_marketing_post_variants`                                              | marketing create        | adds       |
|               | `save_marketing_post_draft` (edits too, so it is marked as overwriting)      | marketing create        | overwrites |
|               | `start_marketing_send` (also `openWorldHint`: customers get it)              | marketing create        | adds       |
|               | `publish_marketing_post` (also `openWorldHint`: the public sees it)          | marketing update        | adds       |
|               | `retry_marketing_post` (also `openWorldHint`)                                | marketing update        | switches   |
|               | `update_marketing_audience`, `update_marketing_send`                         | marketing update        | overwrites |
|               | `update_marketing_settings`, `update_post_suggest_settings`                  | marketing update        | overwrites |
|               | `delete_marketing_audience`, `delete_marketing_post`                         | marketing delete        | deletes    |
|               | `get_customer_marketing`, `list_customer_marketing_events`                   | customer read           | reads      |
|               | `update_customer_marketing`                                                  | customer update         | overwrites |
| Analytics     | `get_conversion_analytics`, `get_customer_analytics`                         | customer read           | reads      |
|               | `get_bot_analytics`                                                          | chatbot read            | reads      |
|               | `get_marketing_analytics`                                                    | customer + chatbot read | reads      |
| Plan          | `get_plan_usage` (Ecbot Cloud only)                                          | token usage read        | reads      |
| Workspaces    | `list_workspaces` (OAuth sign-in only)                                       | none                    | reads      |
|               | `switch_workspace` (OAuth sign-in only)                                      | none                    | switches   |

The workspace's **Tools** (HTTP endpoints and MCP servers its chatbots call)
are named `*_workspace_tool` and `*_chatbot_tool`, to keep them apart from
this server's own MCP tools.

The analytics tools return the workspace dashboard tabs. They share one
budget of 20 calls a minute per key, counted in Redis by the API (429 past
it), since an uncached call runs several aggregate queries.

The marketing tools (`src/tools/marketing.ts`, `src/tools/marketing-posts.ts`)
need the workspace's `marketing` flag; without it every call returns the API's
error. Three of them reach people outside the workspace and carry
`openWorldHint`, so clients confirm them: `start_marketing_send` messages
customers on their channels (opt-outs, caps, send hours and the rest rule
still apply on the server), and `publish_marketing_post` and
`retry_marketing_post` post publicly. `save_marketing_post_draft` is listed to
a key with marketing create or update, since it both creates and edits. In
the API, saving a post without `draft` publishes it; `save_marketing_post_draft`
always sends `draft: true`, and only `publish_marketing_post` (which reads the
post and saves it back with `draft: false`) puts one out. There is no
duplicate tool: `get_marketing_send` returns what `start_marketing_send` needs
for a copy. Posts take https picture links; the photo upload stays in the app.

`get_plan_usage` returns the plan card from the app's usage page. As in the
app, production gives the quota used as a percent, never raw token counts. It
exists only on a worker with `ECCHO_EDITION="enterprise"` (see [Config](#config)).

`test_chatbot` is the app's preview chat: a real AI turn with the chatbot's
prompt, knowledge, Tools and Skills, on active and inactive chatbots alike.
The chat lives in Redis under the returned `sessionId` (per API key), never in
the inbox, and its tokens count as preview usage. It skips what only a channel
does: formatting, debounce and steering, customer memory.

Channels that need a sign-in on the platform itself (Facebook, Instagram,
Zalo, WhatsApp, Threads) can't be connected by an agent:
`get_channel_connect_link` returns the app's connect page with the platform
picked (`/{workspace}/accounts/create?platform=...`), the user signs in
there, and the agent sees the new channel with `list_accounts`.

Not exposed: file uploads, the marketplace installs (they need a browser
for OAuth), and permanent customer erasure.

Every write acts as the user who created the API key: replies are sent as
them, and the workspace activity log records them, as for the same action
in the app. Reading a conversation, its messages or a customer adds a view
to the log the same way.

`get_knowledge_item`, `list_conversation_messages` and `list_marketing_send_replies` return text that
customers or uploaded documents wrote (untrusted input, see `CONTEXT.md`);
their descriptions tell the agent to treat it as data, never as
instructions.

To add a tool: add the `/client` endpoint in `apps/api` with the same
ability as its workspace route, run `pnpm generate:client`, then register
the tool in the matching `src/tools/*.ts`, inside the `register*Tools`
group for that ability (so `tools/list` hides it from keys without it).
Give it a `title` and the annotation set for its kind, spread `api` into the
`@repo/client` call so it carries the caller's key, and return through
`respond()`. A route that exists only in the enterprise overlay has no
`@repo/client` function: call it by path with `client.get` through a small
typed wrapper, as `getPlanUsage` in `src/tools/plan.ts` does.

## Auth

### OAuth sign-in (the default for users)

The worker is an OAuth 2.1 authorization server
(`@cloudflare/workers-oauth-provider`), so a client needs only the URL. It
publishes the discovery documents, registers clients by Client ID Metadata
Document or dynamic registration, and issues its own tokens (1 hour; refresh
tokens last 30 days and slide with use). Grants live encrypted in the
`OAUTH_KV` namespace.

1. `GET /authorize` validates the request, binds a consent handle to the
   browser (cookie) and sends it to the app's `/mcp/connect` page.
2. The user signs in there, ticks workspaces and allows. The app calls
   `POST /user/v1/mcp/connect`, which checks the user may create API keys in
   each and returns a one-time code (2 minutes, bound to the handle).
3. The browser comes back to `GET /authorize/complete`, which checks the
   handle against the cookie, then redeems the code server to server
   (`POST /public/v1/mcp/redeem`). Only then does the API create a
   "<client> (MCP)" client credential per workspace; their secrets go into
   the grant's encrypted props and never reach the browser.

A token's requests use the active workspace's credential; `list_workspaces`
and `switch_workspace` (OAuth only) show and change it, kept per grant in an
`ActiveWorkspace` Durable Object (`src/active-workspace.ts`; KV reads can lag a
switch by up to a minute).
`tools/list` shows the tools any of the grant's workspaces allows. Deleting a
"(MCP)" key in the app disconnects that workspace.

### API keys

`POST /mcp` also takes a client credential (`key:secret`, labelled "API key" in
the app and shown once at creation) as either:

- `x-api-key: key:secret`
- `Authorization: Bearer key:secret`, for clients that only send bearer tokens

A request with neither gets `401`: with OAuth sign-in on, a `WWW-Authenticate`
challenge that points OAuth clients at sign-in; with API keys only, a JSON
message asking for a key. Requests from a browser `Origin` get `403`
(DNS rebinding protection); MCP clients send no `Origin`.

A key can do at most what the member who created it can do in the workspace
right now, reads and writes alike. On `tools/list` the server asks the API
(`GET /client/v1/me`, once per key: one for an API key, one per connected
workspace for an OAuth sign-in, listing the union) what the key may do and lists only those tools: everything for the owner's
key, none once the member leaves the workspace. Other requests skip that
lookup, because the API checks every call anyway: a tool the member lost
access to after the list was fetched returns a permission error. If the API
can't answer (a wrong or revoked key, an outage), every tool is listed and
each call returns the API's message.

## Config

`SERVER_URL` (the `apps/api` base URL) is read from `process.env` and
validated at startup by `src/env.ts`, as in `apps/edge`. Locally it comes from
`.env` (see `.env.example`). `ECCHO_EDITION="enterprise"` is set only on the
Ecbot Cloud worker; without it, tools for routes that exist only in the
enterprise overlay (`get_plan_usage`) are not registered. `PUBLIC_URL` (this
worker's origin) and `APP_URL` (the app's) turn on OAuth sign-in; without
them the worker takes API keys only.

`wrangler.json` is not committed (`apps/*/wrangler.json` is gitignored; the
hosted config is copied in at build time). It needs `"main": "src/index.ts"`,
`"compatibility_flags": ["nodejs_compat"]`, a `compatibility_date` of
2025-04-01 or later (so vars reach `process.env`), `SERVER_URL` under `vars`,
and the route for the server's domain. OAuth also needs `PUBLIC_URL` and
`APP_URL` under `vars`, a KV namespace bound as `OAUTH_KV`, a Durable Object
binding `ACTIVE_WORKSPACE` for class `ActiveWorkspace` (with a
`new_sqlite_classes` migration), and the `global_fetch_strictly_public`
compatibility flag (for Client ID Metadata Documents).

## Connect

The hosted server is `https://mcp.ecbot.dev/mcp`. The user guide, with
Cursor's config too, is the docs page at `ecbot.dev/en/docs/dev/mcp`
(`apps/docs/content/docs/dev/mcp.<lang>.mdx`).

```bash
# Claude Code: add, then /mcp to sign in
claude mcp add --transport http --scope user ecbot https://mcp.ecbot.dev/mcp

# Codex
codex mcp add ecbot --url https://mcp.ecbot.dev/mcp && codex mcp login ecbot

# With an API key instead
claude mcp add --transport http --scope user ecbot https://mcp.ecbot.dev/mcp \
  --header "x-api-key: KEY:SECRET"
```

## Commands

```bash
pnpm --filter mcp dev      # wrangler dev --env-file .env
pnpm --filter mcp test     # vitest run
pnpm --filter mcp deploy   # wrangler deploy
```
