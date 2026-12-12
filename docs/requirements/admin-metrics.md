# Admin metrics catalogue

Purpose: every metric the admin needs to analyse kaeribin, with its definition, source and the step that makes it available.
Status: draft · Last updated: 2026-12-13 · Related: [../plan/steps/STEP-S03-auth.md](../plan/steps/STEP-S03-auth.md), [../context/case-facts.md](../context/case-facts.md)

Available now = served by `GET /api/admin/metrics/auth` (roles `ops_viewer` and up). Everything else needs the listed step and will be added to the admin metrics API in S16.

## A. Accounts and security (available now)

| ID | Metric | Definition | Why |
|---|---|---|---|
| M-A1 | Users by role | count per role, plus active / inactive | who uses each surface |
| M-A2 | Sign-ups per day | `signup` events per Asia/Tokyo day, last 14 days | shipper adoption |
| M-A3 | Never signed in | users with no `last_login_at` | provisioned drivers not onboarded |
| M-A4 | Active users 7d | distinct users with a successful sign-in in 7 days | engagement |
| M-A5 | Sign-ins 24h / 7d | ok, failed, locked counts | health and attack signal |
| M-A6 | Failure rate 24h | failed / (ok + failed); null with no attempts | brute-force signal |
| M-A7 | Locked accounts now | users with `locked_until` in the future | support load |
| M-A8 | Role changes 30d | `role_changed` events | privilege-change audit |

## B. Network and capacity (S05, S16)

| ID | Metric | Definition | Source |
|---|---|---|---|
| M-B1 | Fill rate per leg, by direction | reserved / total (pallets, kg, m³) per leg; average outbound vs return | `leg_capacity` (Exh. 5: 61% / 27%) |
| M-B2 | Empty-leg km | km of legs with zero reservations, today vs baseline | `leg`, `stop` |
| M-B3 | Legs below 40% / above 80% | count; drives the discount and the anchor rule | `leg_capacity` |
| M-B4 | Utilisation by temp zone | reserved / total per zone | `leg_capacity` |
| M-B5 | Anchor share used | hard + standing reserved / anchor share per leg | `reservation` |

## C. Bookings and money (S09, S14, S16)

| ID | Metric | Definition |
|---|---|---|
| M-C1 | Bookings per day, by size, temp zone, direction, hard/standard/standing | count |
| M-C2 | Revenue and take | sum of prices; platform take vs the 8–15% benchmark (Exh. 7, 10) |
| M-C3 | Saving vs benchmark | mean and total of `benchmark − price`; must never be negative |
| M-C4 | Suggestion funnel | quotes → booked; share booked at rank 1 / 2 / 3 |
| M-C5 | Cancellations and 409 "trip filled up" rate | count / quotes |
| M-C6 | Standing reservations | active plans, released slots, credit issued |
| M-C7 | Route-day economics by area type | revenue vs cost per route-day (Exh. 1: rural −¥8,500) with and without kaeribin |

## D. Operations and quality (S11, S12, S15, S16)

| ID | Metric | Definition |
|---|---|---|
| M-D1 | Rejected scans by reason | count per rejection code, per driver (shown in admin, CLAUDE.md) |
| M-D2 | On-time delivery | delivered within the promised window / delivered |
| M-D3 | Shipments by state, and `exception`, `failed_*`, `bumped` counts | state machine log |
| M-D4 | Pickup-to-delivery time | by area type and mode (truck, van) |
| M-D5 | Offline scan sync conflicts | count (S22) |
| M-D6 | Proof of delivery completeness | share with photo and geolocation |
| M-D7 | Disruptions | legs disrupted, reservations re-planned vs cancelled, credits |

## E. Social impact (S16)

| ID | Metric | Definition |
|---|---|---|
| M-E1 | Empty return km avoided | km of return legs carrying kaeribin freight that would have been empty |
| M-E2 | Elder and proxy bookings | shipments with an elder shipper or `booked_by` set |
| M-E3 | Rural reach | deliveries to rural area types per week |

All time bucketing uses `Asia/Tokyo`; money is integer yen; no personal data in metrics.
