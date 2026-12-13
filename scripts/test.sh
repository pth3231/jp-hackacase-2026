#!/usr/bin/env bash
# Usage: scripts/test.sh [--fast] [backend|shared|admin|LINE|mobile|phone|e2e ...]   (default: all)
# --fast: backend without Docker-backed tests, and skip e2e. Each target also runs lint + types.
source "$(dirname "$0")/lib.sh"

FAST=0; TARGETS=()
for a in "$@"; do [ "$a" = "--fast" ] && FAST=1 || TARGETS+=("$a"); done
[ ${#TARGETS[@]} -gt 0 ] || TARGETS=(backend shared admin LINE mobile phone e2e)

for t in "${TARGETS[@]}"; do
  case "$t" in
    backend)
      say "backend"; cd "$ROOT/backend"
      uv run ruff check . && uv run ruff format --check . && uv run mypy
      if [ $FAST = 1 ]; then uv run pytest -m "not docker"; else uv run pytest --cov; fi ;;
    shared)
      say "shared"; cd "$ROOT/frontend/shared"; npm test --silent ;;
    admin|LINE)
      say "$t"; cd "$ROOT/frontend/$t"
      npm run -s lint && npm run -s typecheck && npm run -s test:cov ;;
    mobile)
      say "mobile"; cd "$ROOT/frontend/mobile"
      npm run -s lint && npm run -s typecheck && npm run -s test:cov ;;
    phone)
      say "phone agent"; cd "$ROOT/phone-agent"
      uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest --cov ;;
    e2e)
      if [ $FAST = 1 ]; then say "e2e skipped (--fast)"; continue; fi
      say "e2e (against production builds)"; cd "$ROOT/automation"
      npm run -s lint && npm run -s e2e ;;
    *) echo "unknown target: $t" >&2; exit 2 ;;
  esac
done
say "all requested tests passed"
