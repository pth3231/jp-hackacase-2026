# One-day demo plan

Purpose: what to build, in what order, to finish the demo in one day.
Status: draft · Last updated: 2026-12-13 (cuts approved) · Related: [product decisions](../context/product-decisions.md), [seed data](../data/seed-data.md), [step catalogue](../prompts/), [CONVENTION.md](../../CONVENTION.md)

This is not the roadmap. `roadmap.md` and the step specs from prompt 03 are still to be written; `S..` IDs below point to that catalogue.

## Goal

**Book → QR → pickup scan → delivery scan → admin sees it**, with a LINE message at each stage.

```mermaid
flowchart LR
  A[Shipper books in browser] --> B[Backend reserves capacity]
  B --> C[QR + LINE message]
  C --> D[Driver scans pickup]
  D --> E[Driver scans delivery]
  E --> F[Admin timeline and fill rate]
  D -.-> G[LINE message]
  E -.-> G
```

## Starting point (checked at the start of planning)

| Area | State |
|---|---|
| Sign up and sign in, roles, audit, admin auth metrics (S03), design tokens (S26) | Done |
| LINE web app, driver app | Screens only, demo data |
| Google map with road route (#24) | Built and merged; not tried on a device |
| Scan screen | Written, no screen uses it |
| Network data, booking, state machine, QR, scans, notifications, operations dashboard, E2E | Not started |
| Tests | Backend 107, admin 7, LINE 47, mobile 36 passed; lint and types clean |
| Not run | E2E, coverage, format check, dependency check, real device |

## Decisions since the first plan

| Decision | Detail |
|---|---|
| LINE is for messages only | Messaging API push. No LIFF, LINE Login or MINI App. No tunnel needed. **Needs team approval.** |
| Shipper app | Runs in a normal browser with email and password |
| Recipient | One demo phone (`LINE_DEMO_USER_ID`), a friend of the Official Account |
| Voice messages | Stretch goal, after the demo path works |
| First and last mile vans | **In.** Shipper picks a named van stop; no home addresses yet |
| Price | Fixed, by the pricing formula; no quote expiry |
| Sign-in | Email and password; LINE sign-in decided later |
| Scanning | Needs a network connection |
| Goods | Hazardous goods and chemicals rejected; guaranteed space only for medicine, food, essentials |

## Lanes

| Lane | Owns |
|---|---|
| A | Backend |
| B | Shipper web app |
| C | Driver app |
| D | Admin, E2E, demo |

Each task: one issue, one branch, failing test first. Hours are budgets for a 10-hour day, not predictions.

## Hour 0–1: unblock

| # | Lane | What and how | Expected result | Verify |
|---|---|---|---|---|
| 0a | C | Check #24 against its acceptance criteria; add the missing role tests | Map work is confirmed, not only merged | By hand and `uv run pytest` |
| 0b | C | Run the driver app on the demo phone, Maps keys set, backend over LAN | Sign-in and map work on the device | By hand |
| 0c | All | A writes response schemas and stub endpoints | B, C, D build against real types | `make contract`, typecheck |
| 0d | All | Approve the cuts below | **Done** | |

## Hour 1–5: book a shipment

| # | Lane | Step | What and how | Expected result | Verify |
|---|---|---|---|---|---|
| 1 | A | S01, S02, S05 | Tables: hubs, vehicles, trips, legs, shipments, shipment legs, transitions, scan events, notifications. Seed T1 and T2 both directions and their van loops and stops, driver and vehicle assigned | `GET /api/legs` shows remaining capacity | Migration up and down tests |
| 2 | A | S09 | `POST /api/shipments`: lock legs with `SELECT … FOR UPDATE`, check zone and capacity on truck and van legs, goods rules, fixed price | No overbooking | Two concurrent bookings for the last slot: one success, one 409 |
| 3 | A | S10 | Allowed-transition table; log actor, time, location; booking ends at `awaiting_pickup` | Only listed moves happen | Allowed and forbidden transition tests |
| 4 | B | S17 | Legs list → form → price and saving → confirm; replace demo data | Browser booking is in the database | Component tests, then by hand |
| 5 | C | S20 | `GET /api/driver/shipments` feeds home and detail, truck or van mode | New booking shows on the phone | API role tests, then by hand |
| 6 | D | S16, S23 | `/api/admin/legs`, `/api/admin/shipments`: fill rate, empty-leg km, timeline | Booking raises that leg's fill rate | API test |

## Hour 5–8: scan, deliver, notify

| # | Lane | Step | What and how | Expected result | Verify |
|---|---|---|---|---|---|
| 7 | A | S11 | Signed token with its own secret; `POST /api/scans` checks signature, window, driver, vehicle, state, replay; log rejections | Pickup, hub in, hub out, delivery move the shipment to `delivered` | Expired, tampered, replayed, wrong driver, wrong vehicle, wrong state tests |
| 8 | B | S18 | Show QR (small QR library), poll status and timeline | Screen updates after a scan | Component tests |
| 9 | C | S21 | Connect `ScanScreen` to detail; give the camera an explicit size | Phone scans the QR on the laptop | By hand |
| 10 | A | S13 | Save each notification, then push to LINE. Mock unless `LINE_CHANNEL_ACCESS_TOKEN` is set. A failed push never fails the booking or scan | Phone gets booked, picked up, delivered | Tests with the LINE API mocked, then one real push |
| 11 | D | S24 | List rejected scans in admin | A second scan shows as replay | API test |

## Hour 8–10: freeze and rehearse

| # | Lane | What | Expected result |
|---|---|---|---|
| 12 | All | Code freeze at hour 8, bug fixes only | Stable build |
| 13 | D | Playwright (S25): book, send scans through the API, check admin | Green run; backup if the phone fails |
| 14 | All | `scripts/test.sh`; every role against every new endpoint (written as each endpoint lands) | All pass |
| 15 | All | Rehearse twice, record a backup video | 5-minute demo |
| 16 | D | PR `develop → main` with `Closes #N` lines, when asked | Release ready for review |

**Demo script:** book a return leg and show the saving → phone gets LINE message → admin fill rate rises → driver scans pickup → shipper sees status → driver scans delivery → scan again to show rejection → admin timeline.

**Checkpoints:** API types by hour 1, booking end to end by hour 5, scanning by hour 7. If booking slips past hour 5, drop tasks 10 and 11.

## Cuts (approved)

| Cut | Demo does instead |
|---|---|
| Door addresses for vans | Named van stops |
| Ranking and expiring quotes | Plain list, fixed price, saving |
| Standing reservations, bumping, credits, anchor share | Describe as roadmap |
| Offline scan queue, PDF label, photo proof, push to driver | Time and location as proof |
| LIFF, LINE Login (deferred), admin MFA | Email and password |
| Hazardous and chemical goods | Rejected, by the shipper's declaration |

## Stretch: voice messages (only after task 10 works)

```mermaid
flowchart LR
  V[LINE voice message] --> W[Webhook] --> T[AIAND transcription] --> M[AIAND text model] --> R[Bot replies with draft] --> U[User confirms]
```

| # | What | Expected result |
|---|---|---|
| V1 | `POST /api/webhooks/line`, check `x-line-signature`; `cloudflared tunnel --url http://localhost:8000` | Unsigned requests are rejected |
| V2 | Download the audio; accept only the demo user; limit size | Other senders cost nothing |
| V3 | Send audio to AIAND; reply with the transcript | Demoable on its own, no booking needed |
| V4 | Text model returns from, to, date, size, quantity, zone; validate with Pydantic; ask for missing fields | Draft only; booking needs the user's confirmation |

Do not store or log audio or transcripts.

## Environment variables (add to `.env.example` with the code)

| Name | For |
|---|---|
| `LINE_CHANNEL_ACCESS_TOKEN` | Sending messages |
| `LINE_DEMO_USER_ID` | Demo recipient |
| `LINE_CHANNEL_SECRET` | Webhook check (voice only) |
| `AIAND_API_KEY` | Transcription and text model (voice only) |

## Open items and assumptions

| Item | State |
|---|---|
| AIAND request format, models, audio formats | **Open:** need one example per model |
| AIAND receives personal data | **Open:** check its data terms (APPI) |
| LINE message quota, audio download endpoint | **Assumption**, not checked against current docs |
| Van legs add work to tasks 1, 2, 5 and 7 | **Open:** hour budgets not revised |
| `LINE_DEMO_USER_ID` | **Assumption:** new name, not in product decisions |
