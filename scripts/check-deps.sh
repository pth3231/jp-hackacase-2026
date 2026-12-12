#!/usr/bin/env bash
# Usage: scripts/check-deps.sh      verifies every package.json + package-lock.json pair resolves cleanly.
# `npm ci --dry-run` installs nothing but applies the real resolver, so it fails on peer conflicts and on
# lockfiles that no longer match package.json (the failures `scripts/setup.sh` would hit later).
source "$(dirname "$0")/lib.sh"

PKGS=(automation frontend/shared frontend/admin frontend/LINE frontend/mobile)
bad=0
for p in "${PKGS[@]}"; do
  if out=$(cd "$ROOT/$p" && npm ci --dry-run --ignore-scripts --no-audit --no-fund 2>&1); then
    printf 'ok   %s\n' "$p"
  else
    printf 'FAIL %s\n%s\n' "$p" "$(printf '%s\n' "$out" | grep -E 'ERESOLVE|Found:|peer|Conflicting|could not' | head -6)"
    bad=1
  fi
done
exit $bad
