#!/usr/bin/env bash
# Starts the API for E2E on a throwaway database (never the dev one), recreated on every run
# because the seeded departures are relative to now. Needs `docker compose up -d postgres`.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB=kaeribin_e2e
PSQL=(docker compose --project-directory "$ROOT" exec -T postgres psql -U kaeribin -d postgres -tA)
"${PSQL[@]}" -c "DROP DATABASE IF EXISTS $DB WITH (FORCE)" -c "CREATE DATABASE $DB" >/dev/null

cd "$ROOT/backend"
# Test-only secrets and cheap hashing; AUTH_COOKIE_SECURE=false because E2E speaks plain http.
export DATABASE_URL="postgresql+psycopg://kaeribin:kaeribin@localhost:5432/$DB"
export AUTH_PEPPER="e2e-only-pepper-0123456789abcdef0123456789"
export AUTH_JWT_SECRET="e2e-only-jwt-secret-0123456789abcdef0123456789"
export QR_SECRET="e2e-only-qr-secret-0123456789abcdef0123456789"
export AUTH_COOKIE_SECURE=false AUTH_ARGON_TIME_COST=1 AUTH_ARGON_MEMORY_COST=8 AUTH_ARGON_PARALLELISM=1
export LINE_CHANNEL_ACCESS_TOKEN= LINE_DEMO_USER_ID= # never message a real phone from tests
export BOOTSTRAP_ADMIN_EMAIL=admin@e2e.example BOOTSTRAP_ADMIN_PASSWORD="correct horse battery"
uv run alembic upgrade head
uv run python -m scripts.bootstrap_admin
uv run python -m scripts.seed_e2e
exec uv run uvicorn app.main:app --port "${E2E_API_PORT:-8100}"
