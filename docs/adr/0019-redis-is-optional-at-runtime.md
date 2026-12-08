# Redis is optional at runtime: every call has a fallback

- **Status**: Accepted (2026-12-06)

Redis (Upstash, shared by staging and prod) holds caches, login sessions, inbound dedupe, generation leases, rate limits, cooldowns and one-time codes. An Upstash suspension or network blip used to log everyone out and make inbound processing throw. Every Redis call now goes through `RedisFailoverService`: it tries Redis with a 1 s command timeout, runs a fallback on failure, and then skips Redis on that instance for 30 s before trying again. Fallbacks are bounded per-instance memory for caches, dedupe, leases, cooldowns, locks and short-lived values (MFA challenges, MCP connect codes, channel restore snapshots), and the `sessions` table in Postgres for login sessions. Writes made while Redis is down are replayed when it recovers. Sentry gets one "Redis down" event when an instance starts skipping and one "recovered" event when it comes back, fingerprinted per Redis client and state so every instance's reports group into one issue each.

## Considered Options

- **A boot-time probe (`REDIS_AVAILABLE`)**: what we had. An instance that booted healthy never handled a later outage, and one that booted during an outage never recovered. Removed.
- **A health service that PINGs Redis**: another moving part and still racy. Rejected in favor of judging each real call.
- **Make Redis required and highly available**: costs more than the product earns today.

## Consequences

- While Redis is down, short-lived values written on one instance can't be read on another, and dedupe and rate limits are per instance, so a burst across instances can double-process; the database's unique `(conversation, externalId)` on messages is the last line of defense.
- The hourly inbound reconciliation pauses while Redis fails.
- With Redis up, a missing session key means logged out: Postgres is read only while the failover is skipping, so revoked sessions can't come back.
