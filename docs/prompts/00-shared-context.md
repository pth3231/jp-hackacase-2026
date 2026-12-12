# 00 · Shared context

Purpose: paste this above every other prompt. It is a pointer file: the facts live in the docs below.
Status: draft · Last updated: 2026-12-12 · Related: [README.md](README.md)

## Who you are and what you are building

You work in the repository `pth3231/jp-hackacase-2026`, product **kaeribin** (帰り便, "return trip"), a prototype for **NextGen Hackacase 2026, Case 03 "The Last Mile"**. Before any work read `README.md`, `CLAUDE.md`, `CONVENTION.md`, `AGENTS.md` (plus `frontend/mobile/AGENTS.md` before touching Expo). Those win over everything here on engineering and git process (TDD, strict typing, issue → branch → push, no PRs against `develop`).

kaeribin is an asset-light platform that sells free space on trucks and vans, in both directions, so trucks do not run empty and small shippers get cheap, reliable delivery between urban and rural areas.

## Read these (do not change a decision on your own; if one conflicts with the repo, stop and ask)

| Topic | Doc |
|---|---|
| Case figures | [../context/case-facts.md](../context/case-facts.md) |
| Fixed decisions C1–C17 | [../context/product-decisions.md](../context/product-decisions.md) |
| Recommendation engine (section D) | [../architecture/recommendation-engine.md](../architecture/recommendation-engine.md) |
| Pricing and monthly space (section E) | [../architecture/pricing-and-standing-reservations.md](../architecture/pricing-and-standing-reservations.md) |
| LINE elder-first UX (section F) | [../design/line-mini-app-ux-rules.md](../design/line-mini-app-ux-rules.md) |
| Seed data (section G) | [../data/seed-data.md](../data/seed-data.md) |
| Docs layout and writing rules (H, I) | [../README.md](../README.md) |

Where a prompt says "00 §X": B = case facts, C = product decisions, D = recommendation, E = pricing, F = LINE UX, G = seed data, H/I = docs README.
