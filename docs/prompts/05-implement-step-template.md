# 05 · Implement one step (template)

Purpose: template for smaller coding models; use once per step in a fresh session. Paste 00 first, then this with `STEP-XX` filled in. One step = one issue = one branch.
Status: draft · Last updated: 2026-12-12 · Related: [README.md](README.md)

## Task: implement STEP-XX exactly as specified in `docs/plan/steps/STEP-XX-<slug>.md`

### 0. Read first (in order; do not skip)
1. `CLAUDE.md`, `CONVENTION.md` (and `frontend/mobile/AGENTS.md` if you touch `frontend/mobile`).
2. `docs/plan/steps/STEP-XX-<slug>.md`: your contract.
3. Only the docs it links under "Related". Do not read all of `docs/`.
4. The existing code in the files the step lists.

If the step file is missing, contradicts `CLAUDE.md`, or needs a number/enum/path that is not written anywhere: **stop and ask**.

### 1. Git setup
- Issue `feat: <step title>` (or `chore:`), body Goal / Context-Why / Acceptance criteria (the step's checklist) / Out of scope (the step's "Out"), plus "Depends on #N".
- Branch `feat/<issue#>-<slug>` from `develop`. If a dependency is unmerged, say you are stacking and on which branch (CONVENTION "Stacked branches").

### 2. TDD loop (every test in the step's Test plan, in order)
1. Write the test exactly as named. 2. Run only it; **paste the failing output** and confirm the expected reason. 3. Minimum code to pass; run; **paste the passing output**. 4. Refactor, re-run the app's fast suite. Never skip, delete or loosen a test; if one seems wrong, stop and ask.

### 3. Rules while coding
- Touch only the files the step lists; if you need another, say why in one line first.
- Strict typing as in `CLAUDE.md`. Domain logic is pure code in `backend/app/domain/`; I/O behind interfaces.
- Mock only external boundaries (LINE, push, S3, maps, camera). Real PostgreSQL via testcontainers.
- After any API change run `make contract` and commit the regenerated files.
- UI steps: use the design tokens and components from `docs/design/*`; show loading, empty, error states; elder rules apply to every LINE screen; all copy in English via i18n keys.
- Keep the change ≈ ≤ 400 lines of production code; if it grows, stop and propose a split.

### 4. Before you finish
Run `scripts/test.sh --fast <app>` and then `scripts/test.sh <app>` for touched apps. Tick each acceptance criterion with evidence, do the step's "Demo check" and describe what you saw (screenshot for UI). Commit `type(scope): subject (#issue)`, push, and **stop**. Report: branch, issue link, what changed (≤ 3 bullets), tests added, anything left open.
