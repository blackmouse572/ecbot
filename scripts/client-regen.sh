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

cleanup() { docker rm -f "$PG" "$REDIS" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "==> Starting throwaway Postgres (:$PG_PORT) and Redis (:$REDIS_PORT)"
docker run -d --name "$PG" -e POSTGRES_PASSWORD=password -e POSTGRES_DB=client_regen \
    -p "$PG_PORT:5432" pgvector/pgvector:pg17 >/dev/null
docker run -d --name "$REDIS" -p "$REDIS_PORT:6379" redis:7-alpine >/dev/null
until docker exec "$PG" pg_isready -q -U postgres 2>/dev/null; do sleep 1; done

if [[ ! -f apps/api/.env ]]; then
    echo "==> No apps/api/.env: using .env.example and fresh JWT keys"
    cp apps/api/.env.example apps/api/.env
    pnpm --filter api run generate:keys generate keys
fi

# Exported values win over apps/api/.env (dotenv does not override).
export DATABASE_URL="postgresql://postgres:password@localhost:${PG_PORT}/client_regen"
export DATABASE_SSL=false
export REDIS_HOST=localhost
export REDIS_PORT

# swagger-sync.sh exits 1 when the regenerated client differs from the
# committed one, which is the point here.
if bash scripts/ci/swagger-sync.sh; then
    echo "==> @repo/client was already up to date"
elif ! git diff --quiet -- packages/client/src/client; then
    echo "==> @repo/client regenerated: review and commit packages/client"
else
    echo "client:regen failed (see above)" >&2
    exit 1
fi
