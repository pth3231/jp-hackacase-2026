# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**kaeribin**, a hackathon project (2-day build, 4 members): an asset-light logistics platform that sells truck/van space on published routes, both directions. Context and glossary: `README.md`. Git/issue/PR/docs process: `CONVENTION.md` (read it before any git action; never edit it, propose changes via an issue). Stacked branches (cut from an unmerged work branch) merge strictly base-first; declare the stack in the issue and PR; never merge out of order. No PRs against `develop`: work branches merge straight into it (on request); the only PR is `develop → main`, whose body lists `Closes #N` for every merged issue (issues auto-close only on merge into `main`); close issues manually only when asked. `AGENTS.md` points here, so Claude and Codex share these rules.

## Layout

| Path | What | Stack |
|---|---|---|
| `backend/` | API for all apps | FastAPI, Python 3.12, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16 |
| `frontend/LINE/` | Shipper app (LINE MINI App, a LIFF web app) | React + TypeScript + Vite |
| `frontend/mobile/` | Driver app (camera QR scan, push, offline scan queue) | React Native + TypeScript, Expo |
| `frontend/admin/` | Internal admin web, gatekept | React + TypeScript + Vite |
| `frontend/shared/` | `openapi.json` + generated `api-types.ts` (never hand-edit) | openapi-typescript |
| `phone-agent/` | Japanese phone-call booking service; talks to the API over HTTP only, rules not a model | FastAPI, uv |
| `automation/` | Playwright E2E, runs against **production builds** (`vite preview`), never dev servers | Playwright |
| `docs/` | `adr/` decisions, `system-architecture.png` | |

Backend modules follow the architecture diagram: auth, route & schedule, booking & capacity, shipment management, shipment tracking, notification. Domain logic lives in `backend/app/domain/` as pure code; I/O sits behind interfaces (e.g. `app/storage.py: BlobStorage`).

## Commands

Prefer the scripts (work from any directory): `scripts/setup.sh` (once), `scripts/test.sh [--fast] [backend|admin|LINE|mobile|e2e]`, `scripts/build.sh`, `scripts/run.sh [backend admin LINE]`, `scripts/run.sh mobile`, or `scripts/run.sh --clean [--docker]` (stop stray dev processes). Per-app commands below.

Local services: `docker compose up -d` (PostgreSQL 16, S3 emulator `adobe/s3mock`; MinIO images are no longer pullable). Env vars: copy `.env.example` to `.env`. Auth needs `AUTH_PEPPER` and `AUTH_JWT_SECRET` (each >= 32 chars; auth routes answer 503 until set; changing the pepper invalidates all password hashes); optional `AUTH_TOKEN_TTL_MINUTES`. QR codes and `/api/scans` need `QR_SECRET` (>= 32 chars). LINE messages are pushed only when both `LINE_CHANNEL_ACCESS_TOKEN` and `LINE_DEMO_USER_ID` are set.
First `super_admin`: set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`, then `cd backend && uv run python -m scripts.bootstrap_admin` (no-op if one exists). Public sign-up creates shippers only; a `super_admin` provisions every other role.

| Where | Install | Test | Single test | Lint / types |
|---|---|---|---|---|
| `backend/` | `uv sync` | `uv run pytest` (`-m "not docker"` for fast, no-Docker) | `uv run pytest tests/domain/test_capacity.py::test_name` | `uv run ruff check . && uv run ruff format --check . && uv run mypy` |
| `frontend/admin`, `frontend/LINE` | `npm ci` | `npm test` / `npm run test:cov` | `npx vitest run -t "name"` | `npm run lint && npm run typecheck` |
| `frontend/mobile` | `npm ci` | `npm test` / `npm run test:cov` | `npx jest -t "name"` | `npm run lint && npm run typecheck` |
| `automation/` | `npm ci && npx playwright install chromium` | `npm run e2e` (builds admin, then runs) | `npx playwright test -g "name"` | `npm run lint` |

Run: phone agent `cd phone-agent && uv run python -m agent` (needs `PHONE_DESK_EMAIL`, `PHONE_DESK_PASSWORD`); backend `uv run uvicorn app.main:app --reload`; web apps `npm run dev`; driver app `npx expo start`.
After ANY API change run `make contract` (regenerates `frontend/shared/openapi.json` and types); a backend test and CI fail on stale output.
Pre-commit hooks: `cd backend && uv run pre-commit install` once. They run lint, types and fast tests on changed apps.
Expo SDK changes often: before touching Expo/RN APIs read `frontend/mobile/AGENTS.md` and use the versioned docs it links. Add Expo packages with `npx expo install`.

## TDD (non-negotiable)

1. Red, green, refactor. Write a failing test, run it, confirm it fails for the expected reason, write the minimum code, refactor on green.
2. No production code without a test that failed first. Every bug fix starts with a test that reproduces it.
3. Show evidence: the failing output before the implementation, the passing output after.
4. Never delete, skip, loosen or comment out a test to make it pass without asking the user.
5. Mock only external boundaries: LINE platform, push service, blob storage, maps, native modules (camera). Never mock the code under test. Use real PostgreSQL in tests (testcontainers), never SQLite.
6. Required test categories before the related feature ships: capacity and overbooking (incl. **concurrent booking**); authorisation for every role × every endpoint (deny by default); QR tokens (expired, tampered, replayed, wrong driver, wrong vehicle, wrong state); shipment state-machine transitions (allowed and forbidden); migrations up and down.
7. Coverage floors: 90% lines on domain modules (reservation, capacity, QR, auth), 80% overall per app. A floor, not a target; no meaningless tests.
8. Gates: pre-commit hooks on commit and the full suite run locally before asking for review. `.github/workflows/ci.yml` exists but is not enforced (no branch protection, no deployment yet).

## Styling

- **Web apps (`frontend/admin`, `frontend/LINE`)**: Tailwind CSS v4 via `@tailwindcss/vite`. No other CSS framework, component library (MUI, Ant, etc.) or CSS-in-JS. Admin may add shadcn/ui (copied into the repo); LINE stays lightweight.
- **Driver app (`frontend/mobile`)**: React Native `StyleSheet`. No NativeWind (Expo SDK churn).
- **Shared tokens**: colours, spacing and temperature-zone colours (ambient, chilled, frozen) live in `frontend/shared/tokens`; Tailwind theme and mobile both read from it. Never hard-code hex values or magic spacing in components.
- No inline `style` props in web apps and no ad-hoc CSS files beyond the Tailwind entry file; use utility classes.
- UI work goes through `impeccable` (no default boilerplate look). Deviating from this stack needs an issue and reviewer approval first.

## Strict typing

- Python: `mypy --strict` plus `disallow_any_explicit`; ruff with `ANN` (all functions annotated). No `Any`, no bare `# type: ignore`. Validate input at boundaries with Pydantic models.
- TypeScript: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`; ESLint `strictTypeChecked`. No `any`, no `@ts-ignore`/`@ts-expect-error` without a reason, no `!` non-null assertions; narrow unknown data (`typeof`, schema parse). API types come from `frontend/shared/api-types.ts`.
- Fix type errors at the cause; do not cast around them.

## Dependencies

- After touching any `package.json` or lockfile run `scripts/check-deps.sh` (also a pre-commit hook). It applies npm's real resolver to every package, so peer conflicts and stale lockfiles fail here instead of in `scripts/setup.sh`.
- Upgrade interlocked groups together in one change, never one package at a time: `vitest` + `@vitest/coverage-v8` + `vite` + `@vitejs/plugin-react` + `@testing-library/jest-dom` (web apps); `react` + `react-test-renderer` + `react-native` + `expo` (mobile).
- Mobile: `react` is pinned by the Expo SDK, so `react-test-renderer` is pinned to the exact same version (no caret). Use `npx expo install` to add Expo packages.
- `frontend/shared` takes TypeScript only through `openapi-typescript`'s peer range (`^5.x`); do not add a `typescript` dependency there until that package supports a newer major. `automation` runs the newest TypeScript.
- Remaining npm deprecation warnings in `frontend/mobile` (eslint 9, glob, whatwg-encoding) come from `jest-expo` and `eslint-config-expo`; they clear when those upgrade (eslint 10 currently crashes `eslint-plugin-react`).

## Domain rules (enforce with tests)

- **Capacity**: a route has trips; a trip has ordered legs, outbound and return. Each leg publishes pallets, kg, m³, temperature zones (ambient, controlled 10–20 °C, chilled 2–8 °C, frozen ≤ −18 °C; vehicle body type is separate, see `docs/context/product-decisions.md` C4), time windows, pickup/drop-off spots. Return legs are first-class and shown to shippers; matching prefers legs below the target fill rate. Track fill rate and empty-leg km per leg (shown in admin).
- **Hard reservation** (medicine, food, essentials): guaranteed once confirmed, never overbooked, never bumped; needs matching temperature handling; goods compatibility enforced (no food with chemicals/hazmat); admin-configured share of a leg can be held for anchors until a cutoff. **Standard reservation** may be bumped to the next suitable trip during a disruption, with automatic credit and notification.
- **Enforce capacity in the database** (transactions with row locks or constraints) so concurrent bookings cannot exceed it; prove it with concurrency tests.
- **Shipment state machine**: `draft → reserved → confirmed → assigned → awaiting_pickup → picked_up → in_transit → delivered`; others: `cancelled`, `bumped`, `failed_pickup`, `failed_delivery`, `exception`. Only listed transitions are allowed; log every transition with actor, timestamp, location.
- **Flow**: shipper sends in LINE MINI App → backend reserves atomically → shipper gets QR + LINE message; driver gets the shipment, a printable PDF label, and a push with pickup spot/time; pickup-spot operator is notified via LINE. Pickup scan → `picked_up`; delivery scan → `delivered` with proof (timestamp, geolocation, optional photo in blob storage). Same flow both directions.
- **QR**: encodes only an opaque signed token (HMAC/JWS), no personal data or addresses. Every scan checks signature, validity window, assigned driver and vehicle, expected state, and replay for that step. Offline scans queue on the device with time and location and are validated on sync; conflicts go to `exception`. Rejected scans are logged and shown in admin.

## Security and data

- Admin: not publicly linked, no self sign-up, OIDC with MFA, accounts provisioned only by a `super_admin`; roles `ops_viewer`, `ops_manager`, `super_admin`; deny by default; authorisation enforced **on the server** (hiding UI is not enough); separate admin API prefix with its own auth dependency; session timeout, rate limiting, audit log of every admin action.
- Shippers: LINE Login, verify the LIFF ID token on the server. Drivers: accounts provisioned by their carrier, tied to that carrier's vehicles.
- APPI: minimise personal data, encrypt sensitive fields, never put personal data in logs or QR codes. Blobs only via short-lived presigned URLs (ADR `docs/adr/0001-blob-storage.md`).
- Never commit `.env`; add new variables to `.env.example` in the same change.

### Order dispatch
Booking uses app/shipments and app/models/dispatch.py. Revision 0005 adds the
network and order tables. On a fresh disposable demo target only, run
`cd backend && uv run python -m scripts.seed_dispatch` after migration.
PDF_FONT_PATH overrides the bundled Japanese TTF and PDF_ISSUER sets the issuer
for new document snapshots. See backend/README.md for demo limitations.
