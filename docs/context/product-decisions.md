# Product decisions

Purpose: the fixed product decisions. Do not change one without asking the team.
Status: draft · Last updated: 2026-12-12 · Related: [case-facts.md](case-facts.md), [../architecture/recommendation-engine.md](../architecture/recommendation-engine.md), [../architecture/pricing-and-standing-reservations.md](../architecture/pricing-and-standing-reservations.md), [../design/line-mini-app-ux-rules.md](../design/line-mini-app-ux-rules.md), [../data/seed-data.md](../data/seed-data.md)

**kaeribin** (帰り便, "return trip") sells free space on trucks and vans in **both directions**, so trucks do not run empty and small shippers get cheap, reliable delivery between urban and rural areas. Engineering and git process: [CLAUDE.md](../../CLAUDE.md), [CONVENTION.md](../../CONVENTION.md); those win over this file.

| # | Decision |
|---|---|
| C1 | **Surfaces.** `frontend/LINE`: LINE MINI App (LIFF, React + Vite) for **shippers** (small businesses, farms, pharmacies, shops, vendors with monthly space, elderly residents, family proxies), elder-first UX. `frontend/mobile`: driver app (Expo) with **truck** mode (hub to hub) and **van** mode (local stops to hub), chosen by the driver's vehicle kind. `frontend/admin`: ops web (`ops_viewer`, `ops_manager`, `super_admin`). Recipients and hub operators get LINE messages only. |
| C2 | **Two merged carriers** under one `carrier_group` "Asagiri-Hakusan (merging)": *Asagiri Transport* = **trucks** (region to region trunk), *Hakusan Delivery* = **vans** (local places to the hub warehouse). |
| C3 | **Itinerary shape (MVP):** `[first mile] → one truck segment → [last mile]`. First mile: van pickup at the door or self-drop at a hub/pickup spot. Truck segment: consecutive legs of one truck trip, hub to hub. Last mile: van delivery, pickup at a spot, or partner handover (mocked). More than one truck per itinerary is a Production TODO. |
| C4 | **Body type vs temperature zone are separate.** `body_type`: `dry`, `constant_temp` (10–20 °C), `refrigerated` (chilled 2–8 °C, frozen ≤ −18 °C), `open_top` (oversize only, no rain-sensitive goods). `temp_zone`: `ambient`, `controlled`, `chilled`, `frozen` (`controlled` is new). Supported: dry→ambient; constant_temp→ambient, controlled; refrigerated→chilled, frozen (+ambient if partitioned); open_top→ambient (oversize only). |
| C5 | **Recommendation = hard filter, then rank**; top N = 1–3 (admin setting, default 3). Never show a truck that cannot carry the goods safely. See [recommendation-engine.md](../architecture/recommendation-engine.md). |
| C6 | **Reservations:** `hard` (medicine, food, essentials: never overbooked, never bumped), `standard` (may be bumped to the next suitable trip with credit + notification), `standing` (monthly subscription = recurring hard reservation). |
| C7 | **Shipment state machine as in CLAUDE.md.** Multi-leg progress lives in `shipment_leg` custody (`planned → loaded → unloaded`) updated by handover scans. No new shipment states without asking. |
| C8 | **Price clearly below a regular parcel service**, and the app always shows the saving. |
| C9 | **Seed region: Tokyo urban ↔ western Tama rural**, plus one Tokyo (Koto) ↔ Niigata night trunk. See [seed-data.md](../data/seed-data.md). |
| C10 | **Priority:** (1) the app runs → (2) behaviour correct and tested → (3) UX → (4) UI polish. |
| C11 | **English first, Japanese optional.** All UI copy goes through i18n keys; ship `en` only unless a step asks for `ja`. |
| C12 | **Demo first, rest documented.** `Must` steps are the demo path (book → scan → admin sees it). The 6-month launch is a roadmap table. |
| C13 | **LINE: mock by default, real if configured** (`LIFF_ID`, `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_CHANNEL_SECRET`). Mock = dev login picker + messages logged and stored in the in-app list. The demo never depends on LINE. Add the vars (empty) to `.env.example` in the step that introduces them. |
| C14 | **Maps: Google Maps on native mobile.** Use `react-native-maps` with restricted native SDK keys and Google Routes road geometry from the authenticated backend; keep route content ephemeral and never request volunteer OSM tiles. The web map remains a placeholder. |
| C15 | **Driver app demo on a real phone via Expo.** Playwright E2E drives scans through the API; native E2E (Maestro/Detox) is a Production TODO. |
| C16 | **Git per step:** open the issue, work on `type/<issue#>-<slug>`, push, stop. The reviewer merges into `develop`. |
| C17 | **Accounts (added with the auth step):** email + password (argon2id, per-user salt, server pepper). Public sign-up creates **shippers only**; `delivery` (driver) and the three ops roles are provisioned and role-assigned by a `super_admin`. LINE Login and admin OIDC+MFA remain the production path. Role "admin" = `ops_viewer`, `ops_manager`, `super_admin`. |

Surface note: `delivery` in user-facing role names is the driver role (`frontend/mobile`).
