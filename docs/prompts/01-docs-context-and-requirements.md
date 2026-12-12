# 01 · Docs: context, requirements, seed data

Purpose: prompt to write the problem context, requirements and seed-data docs. Paste 00 first. Output: docs only, no code.
Status: draft · Last updated: 2026-12-12 · Related: [README.md](README.md)

## Task

Write the problem context, requirements and seed-data docs for kaeribin into `docs/` (layout in [../README.md](../README.md)).

## Before you start

1. Read `README.md`, `CLAUDE.md`, `CONVENTION.md`. If `case3.pdf` is available (path from the user, or `~/Downloads/case3.pdf`), read every page and exhibit. If not, use [case-facts](../context/case-facts.md) as the case source and say so in `docs/context/case-summary.md`.
2. Create a GitHub issue `chore: write context and requirements docs` (sections from `CONVENTION.md`) and branch `chore/<issue#>-context-requirements-docs` from `develop`.

## Files to write

1. **`docs/context/case-summary.md`**: the situation (Noto snow, merger as context not the assignment), market, customers, the two carriers, the fund. Cite exhibit numbers for every figure; label real vs fictional. End with "What this means for kaeribin" (5 bullets: empty return km → return legs; elders prefer phone → elder-first LINE + phone booking; pharmacies want guarantees → hard/standing reservations; farms want cheap chilled small lots → chilled fill at return-leg prices; no GPS/whiteboards → driver app scans + admin visibility).
2. **`docs/context/problem-and-users.md`**: one persona table (shipper SME, farm, pharmacy anchor, vendor/essential shop with monthly space, elderly resident, family proxy, truck driver, van driver, hub operator, recipient, ops viewer, ops manager, super admin; columns goal, pain with exhibit, surface, digital literacy, must-have) and a journey for Tanaka Haru (79) sending a box from Okutama to Ota, step by step, with the English copy she sees in LINE.
3. **`docs/context/assumptions.md`**: every decision in the decision docs that is not in the case, numbered: assumption, why, how to validate, owner (blank). Include price multipliers, the 3 km / 15 km / 30 min thresholds, weights, anchor share, Tokyo choice, one truck segment per itinerary, benchmark prices.
4. **`docs/requirements/functional.md`**: group by backend module (Auth · Route & schedule · Recommendation & pricing · Booking & capacity · Standing reservations · Shipment management · Tracking & scans · Notifications · Disruption & bump · Admin metrics · Admin config). Rows: `FR-<MOD>-NN` · "The system shall…" · actor · priority (`Must`/`Should`/`Could`) · source (exhibit, feedback or assumption ID). Cover at least: top-N suggestions with reasons; hard filter on truck type; booking both directions; atomic reservation across all legs; QR per shipment; pickup, hub handover and delivery scans; proof of delivery; standing reservations with release and credit; bump with credit; price never above benchmark; showing the saving; proxy and phone booking; LINE messages to shipper, recipient, hub operator; admin fill rate, empty-leg km, rejected scans, disrupt-a-leg, ranking weights, top-N, anchor share.
5. **`docs/requirements/non-functional.md`**: `NFR-NN` for accessibility (elder rules, WCAG AA), performance (suggestions < 1.5 s on seed data, scan verify < 500 ms), offline scans, security and APPI, auditability, i18n (English only at launch, all strings behind keys), reliability (no overbooking under concurrency), testability (coverage floors), supported devices (LINE iOS/Android phones 360–430 px; admin ≥ 1280 px, usable at 768 px).
6. **`docs/requirements/user-stories.md`**: 10–16 stories "As a … I want … so that …" with Given/When/Then and FR IDs. Must include: elder books a box; son proxy-books; pharmacy sets a standing reservation and releases one day; farm books a chilled return leg; van driver picks up and hands over at the hub; truck driver loads and unloads; van driver delivers with photo; ops disrupts a leg and sees bumps; ops books by phone for an elder.
7. **`docs/data/seed-data.md`**: expand [seed-data](../data/seed-data.md) into full tables (hubs, stops with lat/lng, routes, 7 days of trip schedules, legs with direction/times/capacity/seeded fill, vehicles with all fields, drivers, shippers, standing reservations, admin users) and a "demo scenario" section: the exact bookings the demo makes and which suggestions must come out #1–#3 with the reason (the test oracle for the engine). State that everything is fictional/approximate.

## Done when

- [ ] All files exist with the standard header. Every figure has an exhibit or assumption ID.
- [ ] Every FR has a priority; every story links to FRs.
- [ ] Pushed to the work branch. Stop and report branch and files. Do not merge.
