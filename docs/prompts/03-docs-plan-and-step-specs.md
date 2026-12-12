# 03 · Docs: development plan + one spec file per step

Purpose: prompt to write the roadmap and one spec per step. Paste 00 first; needs the docs from prompts 01 and 02. Output: docs only.
Status: draft · Last updated: 2026-12-12 · Related: [README.md](README.md)

Issue `chore: write development plan and step specs`, branch `chore/<issue#>-plan-specs`.

## Task

Write `docs/plan/roadmap.md` and one file per step in `docs/plan/steps/`. Each step is **one GitHub issue a smaller coding model can finish in one session** (≤ ~400 lines of production code plus tests). Order: **runs → behaviour → UX → UI** (C10).

## 1. `docs/plan/roadmap.md`

- The phase table below with a dependency graph (Mermaid flowchart).
- Hackathon cut line: **Must** steps are the demo path; Should/Could follow.
- "6-month launch" table by month: pilot with Asagiri/Hakusan return capacity (50–70% rates), LINE OA launch in western Tama, first standing contracts with pharmacies/co-op, municipality contract, a second region. KPIs: one commercial (paid bookings/week or return-leg fill rate) and one social (empty return km avoided, or elder deliveries/week).
- Demo script (≤ 10 steps, 5 minutes) using the seeded accounts.

## 2. Step catalogue (exactly these; split if too big, never merge)

| ID | Phase | Pri | Title | Depends on |
|---|---|---|---|---|
| S01 | A Runs | Must | Data model + migrations | – |
| S02 | A Runs | Must | Seed script + fixtures (Tokyo network, 7 days of trips) | S01 |
| S03 | A Runs | Must | Auth per surface: sign up/in (argon2id + salt + pepper), role assignment, admin auth metrics, deny by default (**implemented early, see STEP-S03**) | S01 |
| S04 | A Runs | Must | App shells: LINE, mobile, admin load, call `/health` and one real list endpoint, show seed data, basic navigation | S02, S03 |
| S05 | B Behaviour | Must | Read API: hubs, routes, trips, legs with remaining capacity (both directions) | S02 |
| S06 | B Behaviour | Must | Pricing domain (pure) + tests incl. "never above benchmark" | S01 |
| S07 | B Behaviour | Must | Recommendation domain (pure) + tests using the demo oracle in `docs/data/seed-data.md` | S05, S06 |
| S08 | B Behaviour | Must | `POST /quotes` + quote storage (10-min expiry) | S07 |
| S09 | B Behaviour | Must | Booking: atomic multi-leg reservation, hard/standard, idempotency, concurrency tests | S08 |
| S10 | B Behaviour | Must | Shipment state machine + shipment_leg custody + transition log | S09 |
| S11 | B Behaviour | Must | QR token issue/verify + scan endpoints (pickup, hub_in, hub_out, delivery) + all rejection tests | S10 |
| S12 | B Behaviour | Must | Proof of delivery: presigned photo upload, geo + timestamp | S11 |
| S13 | B Behaviour | Must | Notifications: in-app list + LINE Messaging adapter (mock logs; real only if channel env set) | S09 |
| S14 | B Behaviour | Should | Standing reservations: create, generate 14 days, release before cutoff, credit, anchor share | S09 |
| S15 | B Behaviour | Should | Disruption: disrupt a leg, re-plan standard via the engine, credit, notify; hard untouched | S09, S13 |
| S16 | B Behaviour | Must | Admin API: metrics (fill rate, empty-leg km, rejected scans), settings (weights, top-N, anchor share) | S11 |
| S17 | C UX | Must | LINE booking flow, ≤ 4 screens, elder rules, suggestions with reasons + saving | S08, S09 |
| S18 | C UX | Must | LINE: my shipments, QR screen, status timeline, cancel before pickup | S10, S11 |
| S19 | C UX | Should | LINE: monthly space (create, calendar, release a day), proxy booking | S14 |
| S20 | C UX | Must | Driver app: login, today's run (truck/van mode), stop list, shipment detail | S10 |
| S21 | C UX | Must | Driver app: scan flows (pickup, hub_in/out, delivery + photo), clear accept/reject | S11, S12 |
| S22 | C UX | Should | Driver app: offline scan queue + sync + conflict display | S21 |
| S23 | C UX | Must | Admin: dashboard (KPIs, network map, legs table with fill rate + empty km) | S16 |
| S24 | C UX | Should | Admin: shipments, rejected scans, disrupt-a-leg, standing reservations, settings, phone booking | S15, S16 |
| S25 | C UX | Must | E2E (Playwright, production builds): elder books → driver scans (API-driven) → admin sees it | S17, S18, S23 |
| S26 | D UI | Must | Design tokens: shared source, Tailwind v4 `@theme` (LINE, admin), RN theme + StyleSheet helpers | S04 |
| S27 | D UI | Should | UI polish per surface using `/impeccable` and `docs/design/*` | S17–S24, S26 |

S26 may start after S04. Screens adopt tokens in S17–S24; S27 polishes.

## 3. Format of every `docs/plan/steps/STEP-XX-<slug>.md`

```
# STEP-XX · <title>
Status: draft · Phase: <A–D> · Priority: <Must/Should/Could> · Depends on: <IDs>
Related: <links to FR/NFR IDs, architecture sections, design docs>

## Goal            (1 sentence)
## Why             (1–3 bullets, cite exhibit or user story)
## Scope           (In / Out; name the step that does the Out items)
## Requirements    (table: REQ-XX-NN · "shall" · source FR/NFR)
## Spec            (exact file paths; DB changes + migration name; API; domain rules with exact numbers; UI states)
## Test plan (TDD order)   (every test by file path + name + assertion; mark CLAUDE.md categories)
## Acceptance criteria     (checklist incl. "lint, types, tests green")
## Demo check              (≤ 3 actions)
## Risks / open questions
```

## Rules

- Copy exact numbers, thresholds, enums and paths from the decision docs. Never invent; if missing, add an open question.
- List each step's tests by name before any implementation detail.
- UX steps (S17–S24) reference the screen specs in `docs/design/*`; if absent write "pending design docs (prompt 04)" and still list states and data.
- No step may require a real LINE channel, payment, map tiles or push to pass.

## Done when

- [ ] `roadmap.md` + 27 step files in the format above; no dependency cycles; every Must step is on the path to S25.
- [ ] Pushed to the work branch. Stop and report.
