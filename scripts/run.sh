#!/usr/bin/env bash
# Usage: scripts/run.sh [backend admin LINE]      starts local services + the chosen apps (default: all three)
#        API_HOST=0.0.0.0 scripts/run.sh backend  serves the API on your LAN (needed for a phone; dev data, trusted Wi-Fi only)
#        scripts/run.sh mobile                    starts the Expo dev server (interactive, run it alone)
#        scripts/run.sh --clean [--docker]        stops dev processes left over from earlier runs (--docker also runs `docker compose down`)
# Ctrl+C stops the apps this script started. Docker services keep running: `docker compose down` to stop.
source "$(dirname "$0")/lib.sh"

if [ "${1:-}" = "--clean" ]; then
  # Only processes whose cwd is inside this repo AND that look like our dev servers. uvicorn --reload respawns
  # its worker, so the reloader (and the multiprocessing child) must go too.
  stray() {
    for d in /proc/[0-9]*; do
      pid=${d#/proc/}; [ "$pid" != "$$" ] || continue
      cwd=$(readlink "$d/cwd" 2>/dev/null) || continue
      case "$cwd" in "$ROOT"/backend*|"$ROOT"/frontend/*|"$ROOT"/automation*) ;; *) continue ;; esac
      tr '\0' ' ' <"$d/cmdline" 2>/dev/null | grep -Eq 'uvicorn|vite|expo|multiprocessing\.(spawn|resource_tracker)|npm run dev' && echo "$pid"
    done
  }
  pids=$(stray); say "stray processes"
  if [ -n "$pids" ]; then echo "stopping: $(echo $pids)"; kill $pids 2>/dev/null || true; sleep 2; kill -9 $(stray) 2>/dev/null || true; else echo "none"; fi
  if [ "${2:-}" = "--docker" ]; then say "docker"; (cd "$ROOT" && docker compose down); fi
  exit 0
fi

if [ "${1:-}" = "mobile" ]; then
  cd "$ROOT/frontend/mobile"
  if [ -f "$ROOT/.env" ]; then
    while IFS= read -r entry; do
      case "$entry" in
        GOOGLE_MAPS_ANDROID_API_KEY=*)
          [ -n "${GOOGLE_MAPS_ANDROID_API_KEY:-}" ] ||
            export "GOOGLE_MAPS_ANDROID_API_KEY=${entry#*=}"
          ;;
        GOOGLE_MAPS_IOS_API_KEY=*)
          [ -n "${GOOGLE_MAPS_IOS_API_KEY:-}" ] ||
            export "GOOGLE_MAPS_IOS_API_KEY=${entry#*=}"
          ;;
      esac
    done <"$ROOT/.env"
  fi
  if [ "$(uname -s)" = "Linux" ] && [ -f /usr/share/glib-2.0/schemas/gschemas.compiled ]; then
    export GSETTINGS_SCHEMA_DIR=/usr/share/glib-2.0/schemas
  fi
  exec npx expo start
fi

TARGETS=("$@"); [ ${#TARGETS[@]} -gt 0 ] || TARGETS=(backend admin LINE)
PIDS=()
trap 'say "stopping"; for p in "${PIDS[@]}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true' EXIT INT TERM

say "services"; (cd "$ROOT" && docker compose up -d)
for t in "${TARGETS[@]}"; do
  case "$t" in
    backend) (cd "$ROOT/backend" && exec uv run uvicorn app.main:app --reload --host "${API_HOST:-127.0.0.1}" --port 8000) & PIDS+=($!); echo "backend  http://localhost:8000/docs" ;;
    admin)   (cd "$ROOT/frontend/admin" && exec npm run dev -- --port 5173 --strictPort) & PIDS+=($!); echo "admin    http://localhost:5173" ;;
    LINE)    (cd "$ROOT/frontend/LINE" && exec npm run dev -- --port 5174 --strictPort) & PIDS+=($!); echo "shipper  http://localhost:5174" ;;
    *) echo "unknown target: $t" >&2; exit 2 ;;
  esac
done
wait
