# ADR-0008: Inbound Inbox on Cloud Tasks

- **Status**: Accepted (2026-10-08)
- **Replaces**: ADR-0002 (Postgres inbox), ADR-0007 (BullMQ job as the durable record) and ADR-0011 (no JobDispatcher seam). They were deleted from eccho-ee `docs/adr/` when the engine ADRs moved here; eccho-ee history keeps them.
- **Issue**: #234

No inbound customer message may be lost, so a webhook is acknowledged only after the event is stored somewhere durable (receipt-before-ACK), and the Turn runs later from that record. The durable record is a Cloud Task on the `inbound-event` queue, and the Turn runs inside the task's HTTP callback, so the API can scale to zero between messages. In production the `apps/edge` Worker receives the webhook first: it forwards the raw request to the API, falls back to a Cloudflare Queue when the API is unreachable, and answers the platform 200 only once one of the two holds the message (503 otherwise, so the platform retries).

## Considered Options

- **Fire-and-forget inside the webhook request** (the original code): the platform already had its 200, so any crash, deploy or OOM silently dropped the message. Rejected.
- **Postgres `inbound_events` table + worker + sweeper** (ADR-0002): queryable and replayable in SQL, but a new table, a dual write whose orphans need a sweeper, and a second sweeper for stuck rows. We never needed to query the inbox in SQL. Dropped.
- **BullMQ job enqueued before the ACK** (ADR-0007, shipped and then replaced): one write, stalled-job recovery built in. But its worker runs outside any request, so on Cloud Run (`minScale=0`, CPU throttled) prod had to stay hot at about $73/month, staging and prod workers shared one Upstash queue and stole each other's jobs, and an idle worker still polled Redis per command. Dropped.
- **A `JobDispatcher` seam over BullMQ and Cloud Tasks** (ADR-0011): rejected, because once inbound moved, Cloud Tasks became the only queue transport. Revisit only if a second transport appears.

## Context (2026-10)

Cloud Tasks already backed email, SMS, follow-ups, knowledge ingest and tag classification. Moving the inbox to it fixed the three BullMQ problems above.

## Decision

The Cloud Task is the durable record of an inbound event.

- `InboundInboxService.accept` creates a task on the `inbound-event` queue before the ACK. The task name is `sha256(platform:externalMessageId)`, so a platform redelivery within ~1h is rejected as `ALREADY_EXISTS` (treated as success). The 26h `InboundEventDedupeService` claim inside `MessageProcessorService.process()` covers longer windows and the edge-forwarded path, as before.
- `InboundEventTaskController` (`POST /api/v1/system/tasks/inbound-event`) calls `MessageProcessorService.process` inside the Cloud Tasks HTTP request. A thrown Turn returns 5xx and Cloud Tasks retries; `process()` stays idempotent and releases its dedupe claim on failure.
- Before creating the task, `accept` takes a 26h `inbound-event-enqueued` marker (same store and TTL as the dedupe claim). The hourly reconciliation sweep re-accepts every message from the last 25h, and a task name is only reserved for ~1h, so without the marker each sweep would create a fresh task per recent message.
- If the task can't be created (Cloud Tasks unreachable, missing queue, IAM error), `accept` releases the marker and throws, so the webhook returns 5xx and the platform redelivers (receipt-before-ACK). Only when Cloud Tasks isn't configured at all (no `CLOUD_TASKS_PROJECT_ID`, no emulator host) does `accept` run the Turn inline, fire-and-forget.
- Task callbacks (`/system/tasks/*`) accept only the `CLOUD_TASKS_SYSTEM_API_KEY` key (`@ApiKeyCloudTasksProtected`), not any SYSTEM key. The inbound-event task skips webhook signature checks, so the AI service's SYSTEM key must not be able to forge inbound events.
- The dedupe claim TTL goes from 24h to 26h, so it outlives the 25h reconciliation lookback that the old 26h job retention covered.
- Dedupe, channel rate limit and generation lease use a plain ioredis client (`RedisConnectionProvider`) instead of borrowing the queue's. Their in-memory fallbacks are unchanged.
- `bullmq`, `@nestjs/bullmq`, `InboundEventProcessor`, `ContextualWorkerHost` and the `BullModule` wiring are removed. BullMQ is no longer used anywhere in the API.

## Consequences

- The inbound Turn works at `minScale=0`: it runs inside a request and gets full CPU. Two things still need an instance that is alive and has CPU, so **keep min 1 with CPU always allocated** until they move:
  - Five in-process `@ContextualCron` jobs: `account-token-refresh` (hourly, page tokens stop refreshing without it), `inbound-reconciliation` (hourly), `session-revoke` (hourly), `tool-install-session-prune` (hourly) and `tool-invocation-prune` (daily). Moving them to Cloud Scheduler calling `/system` endpoints is the follow-up that makes min 0 safe.
  - The reply itself when `POC_EDGE_DEBOUNCE_URL` is unset or the edge debounce is down: the in-process `setTimeout` debounce fires after the response.
- Each task calls back the `API_BACKEND_URL` of the environment that created it, so staging can no longer take prod's events.
- No idle Redis polling; Redis commands now scale with messages only.
- Cloud Tasks adds ~50 to 150 ms before the Turn starts. The first 1M operations a month are free.
- The callback's real size ceiling is the API's own 100KB JSON body limit, not Cloud Tasks' 1MB. Inbound webhook bodies are capped at 100KB and API-channel text at 4000 characters, but the event carries the text twice (`text` and `raw`), so a near-limit webhook could exceed it.
- **Deploy gate:** the queue must exist in every environment before this ships, or every webhook returns 5xx. The repo has no deploy pipeline to enforce it, so create it by hand. Retries match the old BullMQ settings (3 attempts, exponential backoff from 2s), and dispatch is bounded so a burst can't send unbounded concurrent Turns at Postgres (BullMQ ran 4 per instance). The Cloud Tasks defaults (100 attempts, 1000 concurrent dispatches) would retry a poison event for days:

  ```sh
  gcloud tasks queues create inbound-event --location=asia-southeast1 \
    --max-attempts=3 --min-backoff=2s --max-backoff=60s \
    --max-concurrent-dispatches=20 --max-dispatches-per-second=20
  ```

- Local dev uses the Cloud Tasks emulator (`inbound-event` is in its `-initial-queue` list); `pnpm setup:local` sets `CLOUD_TASKS_EMULATOR_HOST`. With the emulator host set but the container down, webhooks return 5xx.
- The queue separates environments, but the dedupe, enqueue-marker, lease and rate-limit keys still share one Upstash database with no environment prefix. A staging and a prod event with the same platform message id would collide; that needs a per-environment key prefix (follow-up).
- Follow-up, out of scope here: the `api` service still has Direct VPC egress to `prod-redis-vpc`, which looks unused since Redis moved to Upstash.
- Update (2026-12): the key is `inboundDedupeKey(event)`, the event's `dedupeKey` or else its `externalMessageId`, because Telegram numbers messages per chat and a reaction must not reuse the reacted message's id.
