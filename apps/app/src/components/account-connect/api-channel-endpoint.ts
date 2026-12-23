/** Where a partner's server POSTs a customer message for an API channel. */
export function apiChannelEndpoint(): string {
  const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:9000";
  return `${baseUrl.replace(/\/+$/, "")}/api/v1/client/channels/api/messages`;
}
