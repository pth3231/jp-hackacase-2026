#!/usr/bin/env bash
# Builds what is buildable: regenerates the API contract, then production bundles of admin and LINE,
# and type-checks backend and the driver app. (No backend image or store build is configured yet.)
source "$(dirname "$0")/lib.sh"

say "contract (openapi.json + api-types.ts)"; (cd "$ROOT" && make contract)
for app in "${APPS_WEB[@]}"; do say "build $app"; (cd "$ROOT/frontend/$app" && npm run -s build); done
say "typecheck backend";  (cd "$ROOT/backend" && uv run mypy)
say "typecheck driver app"; (cd "$ROOT/frontend/mobile" && npm run -s typecheck)
say "build finished: frontend/admin/dist, frontend/LINE/dist"
