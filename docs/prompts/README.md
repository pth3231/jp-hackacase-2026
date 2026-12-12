# kaeribin prompt pack

Purpose: prompts that turn case3.pdf, the repo and team feedback into docs, then into code, in a form small models can follow.
Status: draft · Last updated: 2026-12-12 · Related: [../README.md](../README.md), [../context/product-decisions.md](../context/product-decisions.md)

Every run is **`00-shared-context.md` + one task prompt**, pasted into a fresh session in the repo. Each run ends by pushing a branch and stopping so you can review. The facts and decisions that used to sit inside prompt 00 now live in the docs listed there (single source, no drift).

| # | File | Produces | Model |
|---|---|---|---|
| 00 | [00-shared-context.md](00-shared-context.md) | Role + pointers to the decision docs. Paste before every prompt | – |
| 01 | [01-docs-context-and-requirements.md](01-docs-context-and-requirements.md) | `docs/context/*`, `docs/requirements/*`, `docs/data/seed-data.md` | mid/large |
| 02 | [02-docs-architecture.md](02-docs-architecture.md) | `docs/architecture/*`, ADRs 0002–0004 | large |
| 03 | [03-docs-plan-and-step-specs.md](03-docs-plan-and-step-specs.md) | `docs/plan/roadmap.md` + one spec per step | large |
| 04 | [04-design-impeccable.md](04-design-impeccable.md) | `/impeccable`: `docs/design/*`; then S26 tokens | large |
| 05 | [05-implement-step-template.md](05-implement-step-template.md) | Implements one step with TDD | small/mid |

Order: 01 → 02 → 03 → 04 (Part 1) → 05 for S01…S25 in dependency order → 04 Part 2 (S26) any time after S04 → S27 last.

## Decisions baked in (change them in [product-decisions.md](../context/product-decisions.md))

App split kept from the repo (LINE shippers, mobile drivers, admin ops) · truck type is a hard filter then ranking 40/30/20/10 · Tokyo urban ↔ western Tama seed plus a Tokyo–Niigata night trunk · demo first, rest documented · English first, Japanese optional · LINE mocked by default · OpenStreetMap tiles · driver app demo on a phone via Expo · each step opens its issue, branches, pushes, stops.

Step S03 (auth) was implemented ahead of the pack's order; see decision C17.
