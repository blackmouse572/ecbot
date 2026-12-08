/** What the OAuth callback page reports back to the tab that opened it. */
export type OAuthResultMessage =
  | { type: "oauth-success"; payload: { code: string; state: string | null } }
  | { type: "oauth-error"; payload: { error: string; state: string | null } };

/**
 * Same-site fallback for the callback result. Instagram's login page sends a
 * Cross-Origin-Opener-Policy header that cuts the popup off from our tab, so
 * `window.opener` is null by the time the popup is back on our domain.
 */
export const OAUTH_RESULT_CHANNEL = "ecbot-oauth-result";

/** Send the result to the opener, or on the channel when the opener is gone. */
export function sendOAuthResult(message: OAuthResultMessage) {
  if (window.opener) {
    window.opener.postMessage(message, window.location.origin);
    return;
  }
  const channel = new BroadcastChannel(OAUTH_RESULT_CHANNEL);
  channel.postMessage(message);
  channel.close();
}
