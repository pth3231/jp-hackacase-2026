# CONVENTION.md

Team of 4, 2-day build. Source of truth for workflow rules; agents (Claude, Codex) follow it via `CLAUDE.md` / `AGENTS.md`.

## Workflow

`issue → branch → push → develop (on request) → PR to main`

1. **Issue first.** No branch without an issue; every issue has one assignee. Title `type: short goal`; labels `feat` / `fix` / `chore`. Body sections: **Goal** (1 line), **Context/Why**, **Acceptance criteria** (checklist), **Out of scope**. Agents implement only what the issue states.
2. **Branch** from `develop`: `feat/…`, `fix/…`, `chore/…` named `type/<issue#>-<slug>`, e.g. `feat/12-login-form`, `fix/15-null-user`, `chore/18-lint-setup`.
3. **Push the work to that branch first.** Never commit directly to `develop` or `main`.
4. **No PRs against `develop`.** A pushed work branch is merged straight into `develop` (reviewer's request only; an agent may run the merge when asked). The reviewer reviews the pushed branch diff, and local tests must pass first. Agents never merge into `develop` on their own initiative, and never open a PR whose base is `develop` or another work branch.
5. **When `develop` is good, open a PR `develop → main`. This is the only PR type.** `main` is protected: auto-merge is enabled and nothing merges without the reviewer's PR acceptance. One PR per checkpoint. Title `release: <milestone>`. Body: list of merged issues (`Closes #N` each), **What changed** (max 3 bullets), **Tested how** (1 line), **Known gaps**.

## Closing issues

- Commit subjects keep the `(#N)` reference.
- GitHub auto-closes an issue **only when a PR merges into the default branch (`main`)**. Merging a branch into `develop` closes nothing.
- So the `develop → main` release PR body starts with one `Closes #N` line for **every** issue merged into `develop` since the last release. That is what closes them.
- Closing early (once the work is merged into `develop`) is allowed, manually, with a comment linking the merge. Agents close issues only when the reviewer asks.

## Stacked branches

A branch cut from another unmerged work branch (instead of `develop`) is **stacked**. Stacking is allowed only when work truly depends on the base. Then:

1. **Merge strictly base-first.** `#3 → #4 → #5` merges in that order, never out of order. A stacked branch is not merged until every branch below it is merged into `develop`.
2. **Declare the stack** in the issue ("Depends on #N").
3. **After the base merges**, rebase the next branch onto `develop` and re-run the full test suite before it is merged. Never merge a stacked branch into its base branch's target ahead of the base.
4. **Agents** must say when they stack, never request or perform a merge out of order, and stop and ask the reviewer if the base changes (rebase, force-push to a stacked work branch, or retarget) instead of resolving it alone.

## Roles

- **Reviewer/release owner:** one person reviews and accepts every PR into `main` and requests merges into `develop`.
- **Agents:** may draft issues, branches, commits and pushes to their own work branch, and open the `develop → main` PR when asked. They never push to or merge into `main`, never force-push, and stop and wait once work is pushed.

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
