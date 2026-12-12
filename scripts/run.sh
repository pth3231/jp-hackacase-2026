#!/usr/bin/env bash
# Usage: scripts/run.sh [backend admin LINE]      starts local services + the chosen apps (default: all three)
#        scripts/run.sh mobile                    starts the Expo dev server (interactive, run it alone)
# Ctrl+C stops the apps this script started. Docker services keep running: `docker compose down` to stop.
source "$(dirname "$0")/lib.sh"

if [ "${1:-}" = "mobile" ]; then cd "$ROOT/frontend/mobile" && exec npx expo start; fi

TARGETS=("$@"); [ ${#TARGETS[@]} -gt 0 ] || TARGETS=(backend admin LINE)
PIDS=()
trap 'say "stopping"; for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true' EXIT INT TERM

say "services"; (cd "$ROOT" && docker compose up -d)
for t in "${TARGETS[@]}"; do
  case "$t" in
    backend) (cd "$ROOT/backend" && exec uv run uvicorn app.main:app --reload --port 8000) & PIDS+=($!); echo "backend  http://localhost:8000/docs" ;;
    admin)   (cd "$ROOT/frontend/admin" && exec npm run dev -- --port 5173 --strictPort) & PIDS+=($!); echo "admin    http://localhost:5173" ;;
    LINE)    (cd "$ROOT/frontend/LINE" && exec npm run dev -- --port 5174 --strictPort) & PIDS+=($!); echo "shipper  http://localhost:5174" ;;
    *) echo "unknown target: $t" >&2; exit 2 ;;
  esac
done
wait
