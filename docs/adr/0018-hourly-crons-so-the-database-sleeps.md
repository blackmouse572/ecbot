# In-process crons run at most hourly, at minute :00

- **Status**: Accepted (2026-11-11, tightened 2026-11-28)

Production Postgres is Neon, billed by compute time, and it suspends only after 5 idle minutes. The API runs its schedulers in-process (`@ContextualCron`), and uptime checks keep an instance alive, so any cron that fires more often, or at an odd minute, wakes the database again before it can sleep. In November 2026 a 5-minute and a 15-minute cron used up the Free plan's monthly compute and took prod down. So every in-process cron, core or enterprise, fires only at minute :00 and at most once an hour, and work that needs to be sooner goes through a Cloud Task instead. `apps/api/test/common/database/cron-cadence.spec.ts` enforces it, including a linked `src/ee`.

## Consequences

- Hourly jobs (marketing sends and journeys, post suggestions, reconciliation, token refresh) can be up to an hour late; product copy must not promise more.
- Uptime checks hit `/health/live`, which never touches the database. Pointing them at `/ready` would keep Neon awake.
