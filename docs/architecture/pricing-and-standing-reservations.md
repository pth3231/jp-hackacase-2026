# Pricing and monthly space

Purpose: the price formula, size classes and standing (monthly) reservations. All numbers are labelled assumptions.
Status: draft · Last updated: 2026-12-12 · Related: [recommendation-engine.md](recommendation-engine.md), [../context/case-facts.md](../context/case-facts.md)

## Size classes

`S` (≤60 cm, ≤2 kg) · `M` (≤100 cm, ≤10 kg) · `L` (≤160 cm, ≤25 kg) · `cage` (1 roll cage ≈ 1.0 m³, ≤250 kg) · `pallet` (1.1 × 1.1 m, ≤500 kg) · `oversize` (quote only).

## Benchmark (assumed regular national parcel/charter price within Tokyo)

S ¥900 · M ¥1,400 · L ¥2,200 · cage ¥6,000 · pallet ¥9,000.

## kaeribin price

`benchmark × 0.75`
`× 0.60` if the truck leg is a return leg (case: 50–70% of standard rates)
`× 0.90` if the truck leg's fill rate < 40%
`× 1.10` controlled / `× 1.25` chilled or frozen
`× 1.15` hard reservation
`+ ¥200` van first mile, `+ ¥200` van last mile (residents accept ¥200–400, Exh. 3)
Round to ¥10, floor ¥500. **Always show `saving = benchmark_total − price`.** Target: 20–45% below benchmark. A test must assert the price is never above the benchmark.

## Monthly space (standing reservation)

For vendors and essential shops.

- Choose route, weekdays, capacity unit (cages or pallets), temp zone, start month.
- Monthly fee = `per-trip price of that unit × planned trips that month × 0.80`.
- Each planned trip auto-creates a **hard** reservation on the leg. Standing + hard reservations on a leg may not exceed the leg's **anchor share** (admin setting, default 40%).
- The vendor can release one day's slot until **18:00 the day before**. Released space returns to the open market; the vendor gets **50% credit** for that slot.
- Payments are mocked: show the fee and an invoice row, no real charge.
