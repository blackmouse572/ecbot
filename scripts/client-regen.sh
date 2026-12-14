#!/usr/bin/env bash
# Regenerates @repo/client from the API's real swagger output, with no local
# Postgres or Redis needed: starts throwaway pgvector and Redis containers,
# runs scripts/ci/swagger-sync.sh against them (build, migrate, boot, write
# apps/api/swagger.json, pnpm generate:client), then removes the containers.
# Use it instead of hand-editing packages/client/src/client/types.gen.ts.
# Never touches the local `eccho` database.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

command -v docker >/dev/null || { echo "client:regen needs docker" >&2; exit 1; }

PG="ecbot-client-regen-pg-$$"
REDIS="ecbot-client-regen-redis-$$"
PG_PORT="${CLIENT_REGEN_PG_PORT:-55432}"
REDIS_PORT="${CLIENT_REGEN_REDIS_PORT:-56379}"
# Off the dev API's 8080, so the health probe can only reach the API this
# script boots, never a `pnpm dev` already running.
HTTP_PORT="${CLIENT_REGEN_HTTP_PORT:-58080}"

cleanup() { docker rm -f "$PG" "$REDIS" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "==> Starting throwaway Postgres (:$PG_PORT) and Redis (:$REDIS_PORT)"
docker run -d --name "$PG" -e POSTGRES_PASSWORD=password -e POSTGRES_DB=client_regen \
    -p "$PG_PORT:5432" pgvector/pgvector:pg17 >/dev/null
docker run -d --name "$REDIS" -p "$REDIS_PORT:6379" redis:7-alpine >/dev/null

# wait_ready <container> <command...>: up to 60 s, then print its logs and fail.
wait_ready() {
    local name="$1" deadline=$((SECONDS + 60))
    shift
    until docker exec "$name" "$@" >/dev/null 2>&1; do
        if (( SECONDS >= deadline )); then
            echo "$name did not become ready within 60s" >&2
            docker logs "$name" 2>&1 | tail -n 40 >&2
            exit 1
        fi
        sleep 1
    done
}
wait_ready "$PG" pg_isready -q -U postgres
wait_ready "$REDIS" redis-cli ping

# setup:local owns the .env files (keys, key ids, secrets); it only fills
# what is empty, so it is safe to run on an existing setup too.
if [[ ! -f apps/api/.env ]]; then
    echo "==> No apps/api/.env: running pnpm setup:local --yes"
    pnpm setup:local --yes --no-next-steps
fi

# Exported values win over apps/api/.env (dotenv does not override).
export DATABASE_URL="postgresql://postgres:password@localhost:${PG_PORT}/client_regen"
export DATABASE_SSL=false
export REDIS_HOST=localhost
export REDIS_PORT
export HTTP_PORT

# swagger-sync.sh exits 1 both on failure and when the regenerated client
# differs from the committed one. Only the second is success here, and only
# swagger-sync's own out-of-date line (printed after `pnpm generate:client`
# finished) says which: a dirty tree alone could be an old hand edit.
LOG="$(mktemp -t client-regen.XXXXXX.log)"
trap 'cleanup; rm -f "$LOG"' EXIT
if bash scripts/ci/swagger-sync.sh 2>&1 | tee "$LOG"; then
    echo "==> @repo/client was already up to date"
elif grep -q "^@repo/client is out of date" "$LOG"; then
    echo "==> @repo/client regenerated: review and commit packages/client"
else
    echo "client:regen failed (see above)" >&2
    exit 1
fi
