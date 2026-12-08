# The Ecbot MCP Server is a separate Worker over the `/client` API

- **Status**: Accepted (2026-10, OAuth sign-in 2026-12-05)

The MCP server (`apps/mcp`) is a Cloudflare Worker, not routes in `apps/api`. Every tool calls one `/api/v1/client` route through `@repo/client` with a workspace client credential (ADR-0012), so the API enforces the same permissions as the app and the MCP server holds no business logic. Users sign in with OAuth 2.1 (`@cloudflare/workers-oauth-provider`, grants in KV, active workspace per grant in a Durable Object); the user allows workspaces on the app's `/mcp/connect` page, and the API creates a client credential per workspace whose secret stays in the encrypted grant. Sending a client credential directly still works.

## Considered Options

- **MCP routes inside `apps/api`**: the OAuth server, grant storage and per-client state would move into the API, and tools would get a second permission path beside the `/client` routes.

## Consequences

- A new MCP tool needs a `/client` route first, and `pnpm generate:client`.
- The Worker deploys separately from the API, so a tool can ship before the route it needs reaches prod; deploy the API first.
