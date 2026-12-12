# Recommendation engine

Purpose: spec of how kaeribin suggests itineraries (hard filter, then weighted rank).
Status: draft · Last updated: 2026-12-12 · Related: [../context/product-decisions.md](../context/product-decisions.md), [pricing-and-standing-reservations.md](pricing-and-standing-reservations.md)

Pure function in `backend/app/domain/recommendation.py`, no I/O, ≥ 90% line coverage.

**Input:** origin (lat/lng or a pickup spot), destination (lat/lng), ready date, optional deliver-by, goods category, required temp zone, size class × quantity, reservation type.

## Step 1: candidate itineraries

- Origin hubs = hubs within **15 km** of the origin; destination hubs = within 15 km of the destination.
- First-mile options per origin hub: (a) a van trip on the ready date with a stop within **3 km** of the origin that reaches the hub **≥ 30 min** before the truck leg departs; (b) self-drop at that hub or one of its pickup spots.
- Truck segments: legs of one truck trip from an origin hub to a destination hub, departing within 3 days of the ready date, **either direction** (return legs are first-class).
- Last-mile options mirror the first mile (van stop within 3 km, pickup spot, or partner carrier).

## Step 2: hard filters (drop on any failure)

- Remaining capacity ≥ request on **every** leg (pallets, kg, m³, in the required temp zone).
- Vehicle body type supports the temp zone (C4).
- Goods compatibility: no food or medicine with chemicals; hazmat not accepted in the MVP; open-top only for `oversize`, never for food, medicine or rain-sensitive goods.
- No leg is `disrupted`; deliver-by is met if given.
- Hard reservation: the leg's anchor share is not exceeded.

## Step 3: score (each factor 0–1, higher is better)

| Factor | Weight | Formula |
|---|---|---|
| 1. Route proximity | 0.40 | `1 − min(d_km, 5)/5`; `d_km` = distance from origin to the first-mile van's nearest stop (or the self-drop spot), plus the same for the destination, averaged |
| 2. ETA | 0.30 | `(latest_eta − eta)/(latest_eta − earliest_eta)` across candidates; 1.0 if all equal |
| 3. Truck type fit | 0.20 | 1.0 exact zone match; 0.6 over-spec (e.g. ambient goods in a reefer, which protects scarce cold space) |
| 4. Truck info | 0.10 | `0.5 × (1 − min(age_years, 15)/15) + 0.5 × on_time_rate` (brand is shown, not scored) |

`total = Σ weight × factor`. Weights are an admin setting (each ≥ 0, sum = 1). Tie-breakers in order: leg fill rate below the 80% target first → lower price → earlier departure → id. Diversity: at most one candidate per truck trip (the best).

## Step 4: output

Top N (admin setting, default 3), each with `rank`, `total_score`, per-factor breakdown, price, saving vs benchmark, ETA, vehicle summary (body type, brand, model year, age) and reasons. Reasons are code + params (e.g. `{code: "van_near", km: 0.4}`) so clients translate them; examples: "Van passes 0.4 km from you", "Arrives Tue 14:00", "Refrigerated truck, 2021". Rank #1 is labelled **Recommended**.
