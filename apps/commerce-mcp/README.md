# Commerce MCP Server

A Cloudflare Worker that serves MCP tools for the sales software shops in
Vietnam use, one platform per path. Shops connect it to their chatbots as an
Ecbot **Tool** (an `ECCHO` toolkit in `apps/api`, like KiotViet), so the
chatbot can look up products, stock and orders and take an order in chat.

| Path        | Platform    | The shop enters                            |
| ----------- | ----------- | ------------------------------------------ |
| `/sapo/`    | Sapo        | Store name, private app API Key and Secret |
| `/pancake/` | Pancake POS | Shop ID and API key                        |
| `/haravan/` | Haravan     | Private app Access Token                   |

Each platform has `GET|POST /<platform>/authorize` (the connect page) and
`/<platform>/mcp` (Streamable HTTP, stateless). `GET /health` answers `ok`.

## Tools

Every platform has the same eight tools, prefixed with its path so two
platforms can sit on one chatbot: `sapo_search_products`,
`pancake_search_products` and so on. They answer in one shape whatever the
platform (`src/shop.ts`), with ids as strings and money in VND.

| Tool              | Kind  | What it does                                             |
| ----------------- | ----- | -------------------------------------------------------- |
| `search_products` | reads | Products matching a name, with variants, price and stock |
| `get_product`     | reads | One product with all its variants                        |
| `check_stock`     | reads | Stock for sale per variant per branch or warehouse       |
| `list_branches`   | reads | Branches, stores or warehouses                           |
| `find_customers`  | reads | Customers by phone, name or email                        |
| `find_orders`     | reads | Orders by order code or the customer's phone             |
| `create_customer` | adds  | A new customer                                           |
| `create_order`    | adds  | An order the shop still confirms; nothing is charged     |

What `create_order` makes differs by platform: a draft order on Sapo, an
order in status "Mới" on Pancake, an unconfirmed order on Haravan. No tool
deletes, cancels, refunds or changes a price or stock.

A platform may add read-only tools for what only it needs (`extraTools`):
Pancake has `pancake_lookup_address`, since its orders need province and
ward ids (post-July-2025 units, no districts).

Platform gaps, worked around in the provider:

- Haravan's product list has no name filter: `search_products` reads the
  500 newest products and matches names and SKUs here, without accents.
- Haravan's order list has no number or phone filter: `find_orders` scans
  the 200 newest orders for a number, and takes each matching customer's
  last order for a phone.

## Auth

The connect page checks the credentials against the platform, then seals
them with AES-GCM under `BEARER_KEY` into a bearer (`src/bearer.ts`). With a
`redirect_uri` on an allowed origin, the page redirects there with the bearer
as `?code` (the ECCHO install flow: `apps/api` stores it encrypted as the
Tool's credential). Without one it shows the bearer, for any other MCP
client. The worker keeps no state: a shop disconnects by revoking the key on
its platform. A bearer only works on the path of the platform it was made
for.

## Adding a platform

Write `src/providers/<id>.ts` exporting a `Provider` (connect page fields, a
`Shop` with the eight operations, the `create_order` address schema), add it
to `src/providers/index.ts`, and test it against a fake platform as in
`test/sapo.spec.ts`. Then add an ECCHO toolkit entry in `apps/api`
(`eccho-toolkits.constant.ts`) whose base URL ends in `/<id>`.

## Config

`BEARER_KEY` (64 hex characters) and `ALLOWED_REDIRECT_ORIGINS` (the app's
origin) come from `process.env`, checked at startup by `src/env.ts`; locally
from `.env` (see `.env.example`). Set `BEARER_KEY` as a secret
(`wrangler secret put BEARER_KEY`).

`wrangler.json` is not committed (`apps/*/wrangler.json` is gitignored; the
hosted config is copied in by the overlay). It needs `"main": "src/index.ts"`,
`"compatibility_flags": ["nodejs_compat"]`, a `compatibility_date` of
2025-04-01 or later, `ALLOWED_REDIRECT_ORIGINS` under `vars`, and a route.

## Commands

```bash
pnpm --filter commerce-mcp dev          # wrangler dev --env-file .env
pnpm --filter commerce-mcp test         # vitest run
pnpm --filter commerce-mcp check-types
pnpm --filter commerce-mcp deploy       # wrangler deploy
```

## Credits

Endpoints and field quirks come from these MIT and Apache-2.0 projects,
which each serve one shop from environment variables:
[nguyennguyenit/Sapo-MCP](https://github.com/nguyennguyenit/Sapo-MCP) (MIT),
[nguyennguyenit/pancake-pos-mcp](https://github.com/nguyennguyenit/pancake-pos-mcp)
(MIT) and [pluginmd/Haravan-MCP](https://github.com/pluginmd/Haravan-MCP)
(Apache-2.0). No code is copied from them.
