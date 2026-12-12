# CONVENTION.md

Team of 4, 2-day build. Source of truth for workflow rules; agents (Claude, Codex) follow it via `CLAUDE.md` / `AGENTS.md`.

## Workflow

`issue → branch → push → develop (on request) → PR to main`

1. **Issue first.** No branch without an issue; every issue has one assignee. Title `type: short goal`; labels `feat` / `fix` / `chore`. Body sections: **Goal** (1 line), **Context/Why**, **Acceptance criteria** (checklist), **Out of scope**. Agents implement only what the issue states.
2. **Branch** from `develop`: `feat/…`, `fix/…`, `chore/…` named `type/<issue#>-<slug>`, e.g. `feat/12-login-form`, `fix/15-null-user`, `chore/18-lint-setup`.
3. **Push the work to that branch first.** Never commit directly to `develop` or `main`.
4. **Merge into `develop` only when the reviewer requests it.** Agents never merge into `develop` on their own initiative.
5. **When `develop` is good, open a PR `develop → main`.** `main` is protected: auto-merge is enabled and nothing merges without the reviewer's PR acceptance. One PR per checkpoint. Title `release: <milestone>`. Body: list of merged issues (`Closes #N` each), **What changed** (max 3 bullets), **Tested how** (1 line), **Known gaps**.

## Roles

- **Reviewer/release owner:** one person reviews and accepts every PR into `main` and requests merges into `develop`.
- **Agents:** may draft issues, branches, commits and pushes to their own work branch, and open PRs. They never push to or merge into `main`, never force-push, and stop and wait once work is pushed.

## Commits

Conventional Commits: `type(scope): subject (#issue)`, imperative mood. Agents end with their co-author trailer.

## Docs cadence

Event-triggered, not scheduled.

| Doc | Update when | By |
|---|---|---|
| `CLAUDE.md` | A command, env var or architecture fact changes, in the same change | Whoever made the change |
| `CONVENTION.md` | The team agrees to change a rule | Reviewer only; agents propose via an issue |
| `README.md` | Day 1 (what/run/demo URL) and before the demo | Assigned person |

Docs-only changes follow the same path as code: branch, push, and reviewer acceptance (confirmed).

## Engineering rules

TDD, strict typing, domain and security rules, and all commands live in `CLAUDE.md`. No CI gate or deployment for now: pre-commit hooks and a local full-suite run before requesting review are the gates.

## Secrets

`.env` is gitignored; add new variables to `.env.example` in the same change.
