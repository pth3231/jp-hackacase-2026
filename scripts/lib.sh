# Sourced by the other scripts. Resolves the repo root so they work from any directory.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APPS_WEB=(admin LINE)
say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
