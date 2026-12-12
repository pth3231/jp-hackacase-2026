# 02 · Docs: high-level and detailed system design

Purpose: prompt to write the system design docs and three ADRs. Paste 00 first; read the docs from prompt 01. Output: docs only.
Status: draft · Last updated: 2026-12-12 · Related: [README.md](README.md)

## Task

Write `docs/architecture/` and three ADRs in `docs/adr/`. Issue `chore: write architecture docs`, branch `chore/<issue#>-architecture-docs`.

## 1. `docs/architecture/high-level.md`

- **Context diagram** (Mermaid flowchart): actors (shipper, elder, family proxy, vendor, truck driver, van driver, hub operator, recipient, ops) → surfaces (LINE MINI App + Official Account, driver app, admin web) → FastAPI → PostgreSQL, S3 (s3mock locally), LINE Messaging API (mocked adapter), maps (fixed coordinates, no live routing).
- **Module diagram**: keep the modules of `docs/system-architecture.png`, add **Recommendation & Pricing** and **Standing Reservations**. Per module: responsibility, owned tables, endpoint prefix, domain file in `backend/app/domain/`.
- **API prefixes**: `/api/shipper/*` (LIFF/shipper token), `/api/driver/*` (driver token), `/api/admin/*` (admin session + role), `/api/auth/*` (sign up/in), `/health`.
- **Cross-cutting**: auth per surface, deny by default, audit log, idempotency keys on booking and scans, time zone `Asia/Tokyo`, money in integer yen, distances in metres internally.
- **Deployment (now)**: docker compose. Production TODO: AWS Tokyo (ADR 0001).

## 2. `docs/architecture/data-model.md`

Mermaid `erDiagram` plus a table per entity (column, type, constraint, note). Entities: `carrier_group, carrier, hub, stop, vehicle (kind truck|van, body_type, zones[], brand, model, model_year, capacity_pallets, capacity_kg, capacity_m3, on_time_rate), driver, route (kind trunk|van_loop), route_stop, trip, leg (direction outbound|return, seq, from_stop, to_stop, dep_at, arr_at, status scheduled|disrupted|done), leg_capacity (leg_id, temp_zone, total_*, reserved_*, anchor_share), shipper (kind business|resident, booked_by support), address, shipment, shipment_leg (custody planned|loaded|unloaded, role first_mile|trunk|last_mile), reservation (type hard|standard, standing_id nullable), standing_reservation, standing_release, quote (10-min expiry), scan (type pickup|hub_in|hub_out|delivery, accepted bool, reason), proof_of_delivery, credit, notification, setting (ranking weights, top_n, anchor_share, release cutoff), audit_log, user (see the auth step), auth_event`. Mark capacity enforcement: row lock on `leg_capacity` with `SELECT … FOR UPDATE` plus `CHECK reserved_* <= total_*`.

## 3. `docs/architecture/shipper-delivery-interaction.md`

Each flow as a Mermaid `sequenceDiagram` + numbered table (step, actor, request/event, server checks, state change, notification):

1. Quote → suggestions: `POST /api/shipper/quotes` → engine → top N with reasons → quote saved 10 min.
2. Book: `POST /api/shipper/bookings {quote_id, option_rank, idempotency_key}` → one transaction: lock every `leg_capacity` row in id order → re-check → reserve → create shipment + shipment_legs + reservation → commit → issue QR → notify shipper (LINE + QR), drivers per leg, hub operators, recipient (optional). Capacity taken → `409` + fresh suggestions.
3. First mile: (a) van pickup scan → `picked_up`, first leg `loaded`; (b) self-drop scan at hub → `picked_up`.
4. Hub handover: van driver `hub_in` (first leg `unloaded`), truck driver `hub_out` (trunk `loaded`) → `in_transit`.
5. Trunk arrival: truck driver `hub_in` at destination hub (trunk `unloaded`) → hub operator LINE message.
6. Last mile: (a) van `hub_out` then `delivery` scan + proof (timestamp, geo, optional photo via presigned upload) → `delivered`; (b) pickup spot: recipient shows LINE QR, staff/driver scans → `delivered`; (c) partner: `hub_out` with partner reference → `delivered`.
7. Offline scan: queued with time and location → synced → validated in order → conflict → `exception` + admin alert.
8. Disruption: ops marks a leg `disrupted` → standard reservations re-planned (same engine) or cancelled → credit + LINE message; hard/standing stay (ops gets a task list).
9. Standing reservation: create → nightly job generates hard reservations for 14 days → release before cutoff → capacity returns + 50% credit.
10. Phone/proxy booking: ops or family books with `booked_by`; the shipper still gets the LINE message.

Also: **QR token spec** (JWS HS256; claims `sid`, `step`, `exp`, `jti`; no personal data; server checks signature, window, assigned driver and vehicle for that step's leg, expected state, replay via `jti`+step unique; list every rejection code) and **state diagrams** (`stateDiagram-v2`) for the shipment state machine (CLAUDE.md) and the shipment_leg custody machine, with the triggering scan.

## 4. `docs/architecture/api.md`

Table per prefix: method, path, role, request, response, errors. Only endpoints needed by the flows and the screens in `docs/design/*` (≤ 35). Note that OpenAPI → `frontend/shared/api-types.ts` is regenerated with `make contract`.

## 5. ADRs (format of `docs/adr/0001-blob-storage.md`, status `Proposed`)

`0002-recommendation-ranking.md` (hard filter + weighted score; alternatives: pure weighted, lexicographic, ML later) · `0003-vehicle-body-and-temp-zones.md` · `0004-standing-reservations-and-pricing.md` (formula, monthly fee, anchor share, release + credit, "never above benchmark").

## Done when

- [ ] All diagrams render as Mermaid. Every flow has a diagram and a table.
- [ ] Every endpoint in `api.md` is used by a flow or screen; every flow step names its endpoint.
- [ ] Pushed to the work branch. Stop and report.
