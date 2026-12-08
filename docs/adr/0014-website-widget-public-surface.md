# The website widget lives on `/public` with a public key, not on `/client`

> **Status:** accepted
> **Amends:** [ADR-0012](./0012-workspace-client-credential.md)

[ADR-0012](./0012-workspace-client-credential.md) built the `ClientCredential` and the `/client` router prefix for "a third-party client (website chat widget, MCP client, chat adapter)" calling eccho on behalf of a Workspace. A docstring on `ChatbotPreviewPublicController` restated the same expectation: _"The eventual website widget still belongs on `/client`."_

Building the widget ([#374](https://github.com/blackmouse572/eccho/issues/374)) showed that expectation does not survive contact with a browser. `/client` authenticates with `x-api-key: key:secret`, and the widget's code runs on the customer's own public web page — the secret would be in view-source. Anyone could lift it and call the whole `/client` surface as that workspace.

The [API channel](https://github.com/blackmouse572/eccho/issues/373) is the case ADR-0012 actually described: a third party's **server** holds the secret and calls us. It is on `/client`, unchanged.

## Decision

The website widget is a **public surface** (`/public/widget/:key`) authenticated by a **public widget key**, not a `ClientCredential`.

- **The widget key is an identifier, not a credential.** It is `account.externalId` on a `WEBSITE_WIDGET` account and it ships in the embed snippet, the same way an Intercom `app_id` does. It is re-displayable, and nothing about it is protected by being unguessable.
- **The domain allowlist is enforced by the browser, via CSP.** `apps/app` is served by a Cloudflare Worker, which sets `Content-Security-Policy: frame-ancestors <allowedOrigins>` on the widget page. A browser refuses to render the iframe on a site that is not on the list. This is the real boundary.
- **The `parentOrigin` check is advisory and deliberately so.** The widget sends `document.referrer`; the server compares it to the allowlist. It cannot be verified — the `Origin` header on these requests is eccho's own domain, because the iframe is served from there — so it stops a key being casually pasted onto another site and nothing more. Do not "fix" it into an `Origin`-header check: that check would compare eccho against eccho and always pass.
- **Abuse control is Turnstile plus a per-visitor Redis budget**, not `@Throttle`. The global throttler counts in process memory (so the real ceiling multiplies by pod count) and keys on IP, which collapses to the load balancer's address for anonymous visitors. `ChatbotPreviewSessionService` already reached the same conclusion for the same reason.

## Consequences

- Two channels issued by eccho now authenticate in two different ways, on purpose: API channel with a secret on `/client`, widget with a public key on `/public`. The dividing line is where the caller's code runs — a server can hold a secret, a browser cannot.
- ADR-0012's aside about the widget is superseded; its `ClientCredential` decisions are not. The `ChatbotPreviewPublicController` docstring has been corrected in the same change.
- A workspace's widget conversations are reachable by anyone who knows the widget key and can satisfy Turnstile. That is the nature of a public chat widget — the same is true of every hosted competitor. What the key cannot do is read the inbox, list conversations, or reach any other `/client` endpoint.
- If a widget key is abused, the fix is to remove the origin from the allowlist or unlink the account, not to rotate a secret. There is no secret to rotate.
