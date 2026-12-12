# kaeribin

**kaeribin** (帰り便, "return trip") is our prototype for **NextGen Hackacase 2026, Case 03 "The Last Mile"** (Kitamae Mobility Ventures' Last Mile Founders Call). The case, its companies and people are fictional; figures marked "case estimate" are fictional assumptions. Rules for contributors and agents: [CONVENTION.md](CONVENTION.md) (process) and [CLAUDE.md](CLAUDE.md) (engineering, TDD, commands).

## Context

Japan is running out of drivers before it runs out of things to deliver.

- Truck-driver overtime has been capped since April 2024; trucks run at about **38% average load factor** (Exh. 2, real MLIT data).
- At Asagiri Transport, **44% of return kilometres are driven empty**; return loads average 27% (Exh. 5, fictional).
- **41% of shippers** had a shipment refused or delayed for lack of trucks in the past year (Exh. 3, fictional survey, n=300).
- Hakusan Delivery's 144 rural routes lose **¥8,500 per route-day** (¥22,000 revenue vs ¥30,500 cost; Exh. 1, fictional).
- Disasters cut regional roads (Noto, Dec 2026 snow; Jan 2024 earthquake) and rural residents lose shops (Exh. 2–4).

**The challenge:** Kitamae offers seed funding of up to **¥30m**, launch within **6 months**, an **18-month runway**, and requires a working digital product. No funding for more than ¥100m of owned assets; passenger mobility is out of scope (Exh. 9). The merger of Asagiri and Hakusan is context, not the assignment.

## Our approach

An **asset-light platform that optimises truck and van space during delivery**, combining:

- **Route reservation:** shippers book space on published routes.
- **Anchor + fill:** essential-goods customers (pharmacies, food) anchor routes; small shippers fill the remaining space.
- **Hard reservations** for medicines, food and other essentials: guaranteed capacity, never overbooked, never bumped. Standard reservations may be bumped with an automatic credit.
- **Both directions:** every route publishes return-leg capacity so trucks do not run empty on the way back.

Architecture: [docs/system-architecture.png](docs/system-architecture.png). Blob storage decision: [docs/adr/0001-blob-storage.md](docs/adr/0001-blob-storage.md).

## Roles

| Role | Surface |
|---|---|
| Shipper | LINE MINI App (`frontend/LINE`) |
| Driver (carrier side) | React Native app (`frontend/mobile`) |
| Admin (internal ops; `ops_viewer`, `ops_manager`, `super_admin`) | Admin web (`frontend/admin`) |
| Pickup-spot / hub operator | LINE notifications only (decision: no app) |
| Recipient | LINE notifications only (decision: no app) |

## Core flow

1. The shipper opens the LINE MINI App, sees available legs in **both directions** (time windows, pickup spot, price, remaining capacity, temperature zones) and presses **Send**.
2. The backend creates the shipment and **reserves capacity atomically**, then issues a QR and details to the shipper (app and LINE message); the shipment, a printable PDF label and a push (pickup spot, time window) to the assigned driver; and a notification to the pickup-spot operator.
3. **Pickup:** the driver scans the QR; the server verifies it; status becomes `picked_up`.
4. **Delivery:** the driver scans again at the destination; status becomes `delivered` with proof (timestamp, geolocation, optional photo).
5. Return-leg bookings use the same screens and scans. Scans work offline and sync later.

The QR holds only an opaque signed token; the server checks signature, validity window, driver, vehicle, state and replay. Full rules: [CLAUDE.md](CLAUDE.md).

## Out of scope

Owning vehicles, passenger mobility, real payments (mocked), planning the Asagiri–Hakusan merger, product features beyond the setup's example tests.

## Glossary

- **Anchor / fill:** essential-goods customers that anchor a route / small shippers filling remaining space.
- **Route, trip, leg:** a route has trips; a trip has ordered legs, **outbound** and **return**.
- **Hard / standard reservation:** guaranteed and never bumped / may be **bumped** to the next suitable trip.
- **Fill rate:** share of a leg's capacity booked. **Empty leg:** a leg driven with no load.
- **Handover scan:** driver's QR scan at pickup or delivery. **Proof of delivery:** timestamp, geolocation, optional photo.

## Toolchain

| Surface | Technology |
|---|---|
| `frontend/LINE` | LINE MINI App (LIFF web app), React, TypeScript, Vite, Vitest + React Testing Library, msw |
| `frontend/mobile` | React Native, Expo, TypeScript, Jest + React Native Testing Library, expo-camera |
| `frontend/admin` | React, TypeScript, Vite, React Router, Vitest + React Testing Library |
| `backend` | FastAPI, Python 3.12, Pydantic v2, SQLAlchemy 2, Alembic, PostgreSQL 16, pytest, testcontainers |
| `automation` | Playwright E2E against production builds |
| Storage | S3-compatible interface; AWS S3 Tokyo proposed; `adobe/s3mock` locally |

## Commands

See the table in [CLAUDE.md](CLAUDE.md#commands). Quick start:

```bash
scripts/setup.sh                                 # once: .env, services, all dependencies, hooks
scripts/run.sh                                   # backend :8000, admin :5173, shipper app :5174
scripts/run.sh mobile                            # driver app (Expo)
scripts/test.sh [--fast]                         # lint + types + tests, e2e last
scripts/build.sh                                 # contract + production bundles
```

Using the scripts:

- Prerequisites: Docker, [`uv`](https://docs.astral.sh/uv/), Node.js and npm. Run `scripts/setup.sh` first, and edit `.env` if needed.
- They work from any directory and stop at the first failing step.
- `scripts/run.sh [backend admin LINE]` starts Docker services plus the chosen apps (default: all three). Ctrl+C stops the apps; Docker keeps running until `docker compose down`.
- `scripts/run.sh --clean [--docker]` stops dev servers left over from earlier runs (only this repo's uvicorn/vite/expo processes); `--docker` also runs `docker compose down`.
- `scripts/run.sh mobile` is interactive, so run it alone in its own terminal.
- Native mobile maps use restricted Google Maps SDK keys (`GOOGLE_MAPS_ANDROID_API_KEY`, `GOOGLE_MAPS_IOS_API_KEY`) from `.env` when launched with the mobile script; native release builds must set those variables in their build environment. The authenticated backend needs a separate server-only `GOOGLE_ROUTES_API_KEY`. Enable billing and Routes API in Google Cloud, restrict each key to its API and app/platform, and rebuild the native app after changing SDK keys. Never put the Routes key in the mobile app or commit real keys.
- `scripts/test.sh [--fast] [backend|shared|admin|LINE|mobile|e2e ...]` runs lint, types and tests per target (default: all). `--fast` skips Docker-backed backend tests and e2e.

Or by hand:

```bash
cp .env.example .env && docker compose up -d     # PostgreSQL + S3 emulator
cd backend && uv sync && uv run pytest           # all backend tests (needs Docker)
cd frontend/admin && npm ci && npm test          # same for frontend/LINE, frontend/mobile
cd automation && npm ci && npx playwright install chromium && npm run e2e
make contract                                    # after any API change
cd backend && uv run pre-commit install          # once
```

## Assumptions

- Layout is `backend/`, `frontend/{LINE,mobile,admin,shared}`, `automation/`, `docs/` (owner's choice); E2E lives in `automation/` and runs on built apps only, to save RAM.
- The integration branch is `develop` (the remote's name), not `dev`.
- Driver app uses Expo (no existing React Native setup in the repo); E2E for it (Maestro vs Detox) is not chosen yet.
- Shared types live in `frontend/shared`, generated from the FastAPI OpenAPI schema.
- The example capacity test is a pure domain function; DB-level row-lock capacity and concurrency tests come with the booking feature.
- The admin example uses a stub session; OIDC with MFA is wired with the auth feature. LIFF init is not wired yet, so the LIFF SDK mock arrives with it.
- Local S3 emulator is `adobe/s3mock` because MinIO images could not be pulled.
- Hosting is local-only for now (docker compose); no deployment or CI enforcement. The blob-storage ADR is **proposed** (AWS S3 Tokyo once we deploy).
- Docs-only PRs follow the same review path as code (confirmed).

## Open questions

- Maestro or Detox (or another tool) for driver-app E2E?
- Who provisions carriers and drivers, and how are vehicles tied to carriers at launch?
- Hosting and CI enforcement are deferred until there is something to deploy.
