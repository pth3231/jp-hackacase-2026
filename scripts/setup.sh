#!/usr/bin/env bash
# One-time install: env file, local services, and all dependencies.
source "$(dirname "$0")/lib.sh"

[ -f "$ROOT/.env" ] || { cp "$ROOT/.env.example" "$ROOT/.env"; say "created .env from .env.example"; }
say "services (PostgreSQL + S3 emulator)"; (cd "$ROOT" && docker compose up -d)
say "backend";  (cd "$ROOT/backend" && uv sync && uv run pre-commit install)
for app in admin LINE mobile; do say "$app"; (cd "$ROOT/frontend/$app" && npm ci --no-audit --no-fund); done
say "phone agent"; (cd "$ROOT/phone-agent" && uv sync)
say "automation"; (cd "$ROOT/automation" && npm ci --no-audit --no-fund && npx playwright install chromium)
(cd "$ROOT/frontend/shared" && npm ci --no-audit --no-fund)
say "done"
