# Sentry is for faults; expected outcomes go to logs

- **Status**: Accepted (2026-12)

We have one person on call, so Sentry must only hold things someone should look at. A fault is something that should not happen: an unexpected inbound drop ("Inbound dropped: <reason>"), a 5xx, a failed outside-service call (an HttpException whose `cause` is the provider's response, reported as a warning "Provider <status>: METHOD host/endpoint" with the masked body), Redis down. An expected outcome is logged to Cloud Logging and not reported: an inbound skip (`inbound.skipped`, for example an echo or an unknown page), every other 4xx (`http.error` warn line with the reason). Sentry runs in `apps/api`, `apps/ai` and the app; we don't build our own error inbox, and in-app bug reports go to Sentry too.

## Consequences

- A new drop or failure reason must be classified as fault or skip when it is added.
- Provider failures are fingerprinted by host, endpoint, status and route, so a platform changing its API shows up as one issue, not thousands.
- Providers that answer 200 with an error body (Zalo, Shopee, TikTok) are not covered yet.
