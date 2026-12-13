# Seed data (Tokyo, fictional)

Purpose: the demo network, vehicles and accounts used by the seed script and tests. Coordinates are approximate; all names and companies are fictional.
Status: draft · Last updated: 2026-12-12 · Related: [../context/product-decisions.md](../context/product-decisions.md), [../architecture/recommendation-engine.md](../architecture/recommendation-engine.md)

## Hubs (`kind`: cross_dock | base | pickup_spot)

| Code | Name | Area type | Carrier | lat, lng |
|---|---|---|---|---|
| H-KOT | Shin-Kiba cross-dock (Koto) | urban | Asagiri | 35.645, 139.826 |
| H-OTA | Heiwajima depot (Ota) | urban | Asagiri | 35.583, 139.749 |
| H-ITA | Itabashi base | urban | Hakusan | 35.775, 139.680 |
| H-TAC | Tachikawa hub | suburban | Asagiri | 35.697, 139.414 |
| H-HAC | Hachioji base | suburban | Hakusan | 35.666, 139.316 |
| H-OME | Ome base | rural | Hakusan | 35.788, 139.276 |
| H-AKI | Itsukaichi base (Akiruno) | rural | Hakusan | 35.733, 139.217 |
| H-OKU | Okutama depot (Hikawa) | rural | Hakusan | 35.809, 139.097 |
| P-HIN | Hinohara village office pickup spot | rural | Hakusan | 35.727, 139.150 |
| H-NII | Niigata cross-dock (trunk) | regional | Asagiri | 37.916, 139.036 |

## Truck routes (daily; outbound morning, return afternoon, both published)

- `T1` H-KOT → H-TAC → H-OME → H-OKU (dep 06:00, return dep 13:30)
- `T2` H-OTA → H-HAC → H-AKI (dep 06:30, return dep 13:00)
- `T3` H-ITA → H-TAC (dep 07:00 and 15:00, both directions)
- `T4` H-KOT ↔ H-NII night trunk (dep 21:00, return dep 21:00 next day)

## Van loops (from each base, 2 loops/day, 09:00 and 15:00)

`V-OKU` H-OKU → Kori → Ogouchi → Nippara → H-OKU · `V-OME` H-OME → Sawai → Mitake → Kabe → H-OME · `V-AKI` H-AKI → P-HIN → Kazuma → Kamiyotsugi → H-AKI · `V-HAC` H-HAC → Takao → Minami-Osawa → H-HAC · `V-KOT` H-KOT → Toyosu → Monzen-Nakacho → Kiba → H-KOT · `V-ITA` H-ITA → Tokiwadai → Narimasu → H-ITA. Give each stop an approximate lat/lng near the named place.

## Vehicles (≈ 12 trucks, ≈ 10 vans; every body type)

Isuzu Forward 4-t dry (2016) · Hino Ranger 4-t refrigerated (2021) · Mitsubishi Fuso Canter 2-t constant_temp (2019) · Isuzu Elf 2-t open_top (2012) · UD Quon 10-t dry trunk (2018) · Hino Profia 10-t refrigerated trunk (2023) · vans: Suzuki Every (2017), Daihatsu Hijet with chilled box (2020), Toyota HiAce (2015), Nissan Clipper EV (2024), and so on. Capacity per vehicle: pallets, kg, m³ and per-zone split for partitioned reefers. `on_time_rate` 0.85–0.98.

## Seeded fill

Urban outbound legs 55–75% full, rural return legs 10–30% full (mirrors Exh. 5: 61% / 27%). Some legs below 40% so the discount shows. One leg is `disrupted` for the demo.

## Accounts

- Shippers: Okutama Sakura Pharmacy (anchor, chilled medicine, standing Mon/Wed/Fri), Hinohara co-op store (anchor groceries, standing Tue/Thu/Sat), Ome Kabe Farm (produce, uses return legs to Koto), Akiruno bakery, Koto online shop (urban SME sending to rural customers), **Tanaka Haru, 79, Okutama** (elder, sends a box to her son in Ota), **Tanaka Kenji, Ota** (son, proxy-books for his mother).
- Drivers (`delivery` role): 25 per carrier, 50 total (Asagiri Transport, Hakusan Delivery), each tied to their carrier via `users.carrier`; seeded by `backend/scripts/seed_drivers.py` from `driver_names.py` (plausible Japanese names, not real people). Vehicle ties come with the vehicles model.
- Admin: one each of `ops_viewer`, `ops_manager`, `super_admin`.

## Economics shown in admin

Route-day revenue/cost per area type from Exh. 1 (case estimate applied to Tokyo), so the "rural route loss" headline uses real case numbers.

## Wider network (synthetic seed only)

`scripts/seed_synthetic.py` also lays long routes with one truck each: T11 平和島 – 沼津 – 静岡 – 浜松 – 名古屋, T12 立川 – 甲府 – 松本 – 長野, T13 大宮 – 郡山 – 福島 – 仙台, T14 千葉 – 土浦 – 水戸 – いわき, with van loops at 名古屋 and 仙台. Running the script again adds whatever hubs and routes are missing and carries each timetable forward to five days ahead.
