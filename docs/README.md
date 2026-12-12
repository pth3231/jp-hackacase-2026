# Docs index

Purpose: where every kaeribin document lives and the rules for writing them.
Status: draft · Last updated: 2026-12-12 · Related: [../README.md](../README.md), [../CLAUDE.md](../CLAUDE.md), [../CONVENTION.md](../CONVENTION.md)

## Layout

| Folder | Holds |
|---|---|
| `context/` | [case-facts.md](context/case-facts.md), [product-decisions.md](context/product-decisions.md); later case-summary, problem-and-users, assumptions |
| `requirements/` | functional, non-functional, user stories, admin-metrics (written with the auth step) |
| `architecture/` | [recommendation-engine.md](architecture/recommendation-engine.md), [pricing-and-standing-reservations.md](architecture/pricing-and-standing-reservations.md); later high-level, shipper-delivery-interaction, data-model, api |
| `design/` | [line-mini-app-ux-rules.md](design/line-mini-app-ux-rules.md); later design system, tokens, per-surface screen specs |
| `plan/` | roadmap and one spec file per step in `plan/steps/` |
| `data/` | [seed-data.md](data/seed-data.md) |
| `adr/` | decision records (0001 blob storage; 0002-0004 planned) |
| `prompts/` | the prompt pack used to generate and implement the above ([README](prompts/README.md)) |

## Writing rules

- Do only what the task asks; do not invent features, screens or endpoints that are not listed.
- Mark anything not in the case as **Assumption** and list it in `context/assumptions.md`.
- Every doc starts with: purpose (1 line), status (`draft`), last updated date, related docs.
- English only (decision C11). Mermaid for diagrams. Tables over prose. Short sentences.
- Git follows [CONVENTION.md](../CONVENTION.md): issue first, `type/<issue#>-<slug>` branch, push, stop. Never push to `develop` or `main`.
