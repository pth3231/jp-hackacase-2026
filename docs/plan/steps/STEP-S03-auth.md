# STEP-S03 · Auth: sign up, sign in, roles, admin auth metrics

Status: implemented (branch `feat/20-auth-roles`, issue #20) · Phase: A Runs · Priority: Must · Depends on: S01 (schema is created here for the auth tables only)
Related: [../../context/product-decisions.md](../../context/product-decisions.md) C17, [../../requirements/admin-metrics.md](../../requirements/admin-metrics.md), CLAUDE.md "Security and data"

## Goal
Email + password accounts with strong hashing, the roles `shipper`, `delivery`, `ops_viewer`, `ops_manager`, `super_admin`, role assignment by a super admin, and the first admin metrics.

## Why
- Every surface needs an identity before bookings exist; roles gate every later endpoint (deny by default).
- Admin must be able to see who uses the system and whether sign-in is under attack.

## Scope
- In: tables `users`, `auth_events`; `POST /api/auth/signup|signin`, `GET /api/auth/me`; admin `POST/GET /api/admin/users`, `PATCH /api/admin/users/{id}/role|active`, `GET /api/admin/metrics/auth`; lockout; bootstrap script; `.env.example` vars.
- Out: frontend screens (next step, S04), LINE Login and LIFF verification (C13), admin OIDC + MFA, refresh tokens, password reset by email, rate limiting by IP, pepper rotation, session revocation list.

## Decisions
| Topic | Decision |
|---|---|
| Password storage | argon2id (time 3, memory 64 MiB, parallelism 4), random 16-byte salt per hash (built into the hash string), plus a **pepper**: `HMAC-SHA256(AUTH_PEPPER, password)` is what argon2 hashes. The pepper lives only in the environment, never in the database. Hashes are upgraded on sign-in when parameters change. |
| Password policy | 10–128 characters, at least 5 distinct characters, not equal to the email. No composition rules (long passphrases are friendlier for elders). |
| Sign-up | Public, shipper only. A `role` field in the body is a 422. Delivery and admin accounts are created by a `super_admin` (`POST /api/admin/users`), because drivers are carrier-provisioned and admin has no self sign-up (CLAUDE.md). The first super admin comes from `scripts.bootstrap_admin`. |
| Roles | `admin` in the product language = `ops_viewer`, `ops_manager`, `super_admin`. `delivery` = driver. Role is read from the database on every request, so a role change or deactivation applies to tokens already issued. |
| Tokens | HS256 JWT, 30 min, claims `sub, iat, exp, jti`. Secret from `AUTH_JWT_SECRET` (≥ 32 chars). |
| Brute force | 5 consecutive failures lock the account for 15 minutes; row-locked so parallel guesses cannot skip the counter. One generic 401 for wrong password, unknown email, inactive and locked; an unknown email still costs one hash verification. |
| Privacy (APPI) | `auth_events` stores ids and roles only: no email, password or IP. Responses never include hashes. |
| Admin safety | The last active super admin cannot be demoted or deactivated. |

## Test plan (all written first, in `backend/tests`)
- `domain/test_password.py`: salt makes hashes differ, wrong password, pepper mismatch, short pepper, malformed hash, rehash, policy table.
- `domain/test_lockout.py`, `domain/test_roles.py`.
- `api/test_auth.py`: sign-up creates a shipper, role spoofing 422, argon2id in DB, duplicate email, weak password, sign-in, indistinguishable failures, lockout and expiry, counter reset, missing/garbage/tampered/expired tokens, deactivated user.
- `api/test_admin_users.py`: **role × endpoint matrix** (anonymous + all 5 roles) for create, list, metrics, role and active changes; provisioned delivery sign-in; duplicates; role change applies to old tokens; last super admin; 404; filter + pagination.
- `api/test_metrics.py`, `api/test_bootstrap.py`; `tests/migrations` covers upgrade/downgrade of 0002.

## Acceptance criteria
- [x] Migration `0002_users_and_auth_events` up and down.
- [x] All endpoints above, deny by default, server-side role checks.
- [x] `make contract` outputs regenerated (`frontend/shared/openapi.json`, `api-types.ts`).
- [x] Ruff, mypy (strict) and pytest green; coverage ≥ 90% on auth and domain modules.

## Demo check
1. `cd backend && uv run python -m scripts.bootstrap_admin`, start the API, sign in with that account at `POST /api/auth/signin`.
2. `POST /api/admin/users` with `"role": "delivery"`; sign in as that user.
3. `GET /api/admin/metrics/auth`.

## Risks / open questions
- Admin on passwords only is an interim; production needs OIDC + MFA (CLAUDE.md).
- Rotating `AUTH_PEPPER` invalidates all hashes; add a `pepper_version` column before the first rotation.
- Lockout is per account, so an attacker can lock a victim out; add IP/rate limiting at the edge.
- Sign-up reveals whether an email exists (409). Acceptable for the prototype; use email verification in production.
