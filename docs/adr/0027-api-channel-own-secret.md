# The API channel authenticates with its own secret

- **Status**: Accepted (2026-12)
- **Amends**: [ADR-0012](./0012-workspace-client-credential.md), [ADR-0014](./0014-website-widget-public-surface.md)

Connecting an API channel already issues a signing secret, yet sending it a message also needed a workspace client credential, which opens the rest of `/client` too. The caller now sends the channel's own secret as `Authorization: Bearer <signingSecret>` to the same `/client/channels/api/messages` route. The channel is found by `accountKey` and the workspace comes from that channel. A leaked secret can only post messages to one channel, and rotating it cuts the caller off. Client credentials in `x-api-key` keep working on this route for integrations built before this.

## Considered Options

- **Account key only**: the key is an identifier shown in the app and sent in callbacks, so anyone who saw it could post as a customer and spend the workspace's tokens. The website widget accepts that because a browser cannot hold a secret; an API channel caller is a server.
- **HMAC-signed requests**: hides the secret from the request, but every caller has to implement signing before its first message, over a connection that is already HTTPS.

## Consequences

- One secret does both jobs: it authenticates inbound messages and signs outbound callbacks. Rotating it changes both at once.
- An unknown `accountKey` and a wrong secret get the same 401.
