# One-off data scripts run from admin endpoints, not a CLI

- **Status**: Accepted (2026-12-01)

Deploys run only in CI and nobody has a shell on the Cloud Run API, so CLI commands (`nestjs-command`) for data fixes were never run on prod. One-off scripts are now super-admin endpoints in the `maintenance` module (`GET /v1/admin/maintenance/scripts`, `POST .../:script/run` with `dryRun`), run from Admin > Scripts. Each run happens inside the request (Cloud Run allows 600 s), holds a Redis lock per script, and is recorded as an activity, which is also the run history.

## Consequences

- A script must finish inside one request; longer work needs a Cloud Task instead.
- Scripts that need something prod can't do stay on the CLI (for example `migrate:template`, since prod's email provider has no template import).
