# Overview

Background work in `apps/api` goes through one port, `QueueClient` (`src/common/queue/`), bound by the global `QueueModule` to the driver `QUEUE_DRIVER` names. Whatever the driver, a job is a POST back to the API, so it runs inside an HTTP request and gets full CPU even on a scale-to-zero Cloud Run instance.

| `QUEUE_DRIVER` | Runs jobs on                                  | Use for                    |
| -------------- | --------------------------------------------- | -------------------------- |
| `cloud-tasks`  | Google Cloud Tasks (or its emulator)          | hosted production          |
| `inline`       | this process, once, no retry, lost on restart | development without Docker |

Unset, it is `cloud-tasks` when `CLOUD_TASKS_PROJECT_ID` or `CLOUD_TASKS_EMULATOR_HOST` is set, else `inline`. Inline posts each job to `http://127.0.0.1:<HTTP_PORT>` at least 1 s after it was enqueued, and the task routes still check the key, so it needs `CLOUD_TASKS_SYSTEM_API_KEY` set to a seeded SYSTEM key; without it, `enqueue` throws.

- **Client**: inject `QueueClient`. `CloudTasksQueueClient` (`src/worker/`) is the old name, forwarding to it until every caller moves; don't use it in new code
- **Consumers**: one `<feature>.task.controller.ts` per queue, registered in `src/router/routes/routes.tasks.module.ts`
- **Recurring work**: `@ContextualCron` schedulers (see `src/common/database/decorators/contextual-cron.decorator.ts`)

# Table of Contents

- [Overview](#overview)
- [Table of Contents](#table-of-contents)
- [Enqueueing a job](#enqueueing-a-job)
- [Handling a job](#handling-a-job)
- [Queues](#queues)
- [Local development](#local-development)
- [Redis](#redis)

## Enqueueing a job

```ts
await this.cloudTasksClient.enqueue(
    FOLLOWUP_QUEUE, // queue name, also the callback route
    ENUM_FOLLOWUP_PROCESS.FIRE, // jobName, sent in the body
    payload, // spread into the body next to jobName
    { taskName, scheduleTime } // both optional
);
```

- The task POSTs `{ jobName, ...payload }` to `${API_BACKEND_URL}/api/v1/system/tasks/<queue>` with the `CLOUD_TASKS_SYSTEM_API_KEY` as `x-api-key`. Each environment's tasks call that environment's own API.
- The examples here use the old client's option names; on `QueueClient` they are `dedupeId` and `runAt`.
- `taskName` dedupes: Cloud Tasks rejects a name that was used in roughly the last hour, and the client treats `ALREADY_EXISTS` as success. Names allow only `[A-Za-z0-9_-]`, so hash external ids (see `InboundInboxService.taskName`).
- `enqueue` retries `createTask` 3 times with a short backoff, then throws. Decide per caller whether a failure should fail the request or fall back.

## Handling a job

Follow `.agents/skills/eccho-backend/references/task-controllers.md`. In short: `@ApiKeyCloudTasksProtected()` (only the `CLOUD_TASKS_SYSTEM_API_KEY` key passes), a doc decorator, `@Response('<feature>.task.processed')`, `@RequestTimeout(...)` for long work, and `@Post('/<queue>')` on a controller with `path: '/tasks'`.

A thrown handler returns 5xx and Cloud Tasks retries the task with the queue's retry config, so handlers must be idempotent. The HTTP request context gives the handler its own MikroORM `EntityManager` fork.

## Queues

| Queue                     | Consumer                              | Notes                                                                                                                                  |
| ------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `email`                   | `EmailTaskController`                 |                                                                                                                                        |
| `sms`                     | `SmsTaskController`                   |                                                                                                                                        |
| `followup`                | `FollowupTaskController`              | delayed with `scheduleTime`                                                                                                            |
| `knowledge-ingest`        | `KnowledgeIngestTaskController`       |                                                                                                                                        |
| `customer-tag-classifier` | `CustomerTagClassifierTaskController` |                                                                                                                                        |
| `inbound-event`           | `InboundEventTaskController`          | Inbound Inbox, runs the Turn pipeline (ADR-0008)                                                                                       |
| `history-import`          | `HistoryImportTaskController`         | one chunk of a channel's old-message import; own queue so it never takes dispatch slots from `inbound-event`                           |
| `agent-learn`             | `AgentLearnTaskController`            | one agent builder learn run (read picked channels, ask apps/ai, save the draft); own queue so a slow learn never holds `inbound-event` |
| `conversation-memory`     | `ConversationMemoryTaskController`    | folds history past the window into the summary                                                                                         |
| `reply-missed`            | `ReplyMissedTaskController`           | delayed check that a customer message got a reply                                                                                      |
| `integration-event`       | `IntegrationTaskController`           | works out who hears about a workspace event                                                                                            |
| `integration-delivery`    | `IntegrationTaskController`           | one event to one chat or webhook, 5 attempts                                                                                           |

A new queue must also be created in each GCP environment and added to the emulator's `-initial-queue` list in `docker-compose.yml`. Always set the retry and dispatch limits: the Cloud Tasks defaults (100 attempts, up to 1h backoff, 1000 concurrent dispatches) retry a poison job for days and let a burst flood Postgres. For example, the inbound queue (ADR-0008):

```sh
gcloud tasks queues create inbound-event --location=asia-southeast1 \
  --max-attempts=3 --min-backoff=2s --max-backoff=60s \
  --max-concurrent-dispatches=20 --max-dispatches-per-second=20
```

The task callback runs inside the API's 100KB JSON body limit, so keep payloads well under that.

## Local development

Set `CLOUD_TASKS_EMULATOR_HOST=localhost:8123` and run the `cloud-tasks-emulator` service from `docker-compose.yml`. See the comments next to `CLOUD_TASKS_*` in `.env.example` for the `API_BACKEND_URL` the emulator needs.

## Redis

Redis is not a queue backend. `RedisConnectionProvider` (`src/common/redis/`) holds one plain ioredis client for short-lived keys: the inbound dedupe claim, the channel rate limit and the generation lease. Every Redis call goes through `RedisFailoverService`: it tries Redis and, when a call fails or takes over 1 s, answers from the caller's in-memory fallback and skips Redis on that instance for 30 s. Writes made on a fallback (dedupe claims and releases, cache sets and deletes, cooldowns, one-time codes) are replayed into Redis once it answers again. When a Redis call fails during the hourly reconciliation sweep, the sweep waits out the 30 s pause once and goes on; it stops if Redis is still failing after that. One failed call is only logged, since a late timer on throttled background CPU reads as a timeout. An outage sends one Sentry event when the first call after the pause fails too, and a recovery event only follows a reported outage.
