import { apiChannelEndpoint } from "./api-channel-endpoint";

/** Stands in for the secret where the app can no longer show the real one. */
export const SECRET_PLACEHOLDER = "<SECRET>";

/** The customer id in the test message and in the sample reply to it. */
export const TEST_SENDER_ID = "test-01";

/** A command that sends one test message into an API channel, ready to paste. */
export function apiChannelCurl({
  accountKey,
  secret = SECRET_PLACEHOLDER,
  text,
}: {
  accountKey: string;
  secret?: string;
  text: string;
}): string {
  const body = JSON.stringify(
    { accountKey, senderId: TEST_SENDER_ID, text },
    null,
    2,
  ).replaceAll("\n", "\n  ");
  return [
    `curl ${apiChannelEndpoint()} \\`,
    `  -H "Authorization: Bearer ${secret}" \\`,
    '  -H "Content-Type: application/json" \\',
    // Single quotes hold the body, so one inside it has to be escaped.
    `  -d '${body.replaceAll("'", "'\\''")}'`,
  ].join("\n");
}
