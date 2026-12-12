# 04 · Design: design system + screen specs for LINE, driver app, admin

Purpose: `/impeccable` prompt for the design docs (Part 1) and token implementation (Part 2 = step S26). Paste 00 first.
Status: draft · Last updated: 2026-12-12 · Related: [README.md](README.md)

Issue `chore: design system and screen specs`, branch `chore/<issue#>-design-system`. Part 1 is docs only. Part 2 runs only after Part 1 is pushed and reviewed. Note: a first design system (tokens in `frontend/shared/tokens.*`, components in `frontend/LINE/src/ui`) already exists; extend it instead of starting a parallel one.

---

/impeccable Create the kaeribin design system and screen specs for three surfaces that share one visual language. Order: (1) design docs, (2) tokens in code. **Do not restyle screens whose flow does not work yet** (runs → behaviour → UX → UI).

## Stack (fixed)

| Surface | Path | Styling |
|---|---|---|
| LINE MINI App (shippers, elder-first) | `frontend/LINE` (React + Vite + LIFF) | **Tailwind CSS v4**, CSS-first `@theme` in `src/index.css`, `@tailwindcss/vite`, no `tailwind.config.js` |
| Admin web (ops) | `frontend/admin` (React + Vite + React Router) | **Tailwind CSS v4**, same `@theme` tokens |
| Driver app | `frontend/mobile` (Expo, React Native) | **`StyleSheet.create`** + a typed theme, no styling library |

**Token source of truth:** shared tokens in `frontend/shared` (plain TS, no framework imports) generate the Tailwind `@theme` block (a test fails if it is stale) and the RN theme. Semantic names identical on both sides (`bg`/`canvas`, `surface`, `text`/`fg`, `border`, `primary`, `primary-pressed`, `on-primary`, `success`, `warning`, `danger`, `info`, each status with a `*-soft` tint). Check how apps consume `frontend/shared` today and follow it.

## Visual language (light theme only)

- **Map-centric**: map is the hero (admin network map, driver run map); floating white cards with soft shadows; radius cards 16–20, inputs/chips 12, pills full.
- **List rows**: circular badge left, bold title, muted meta line `"0.4 km • Arrives 14:00"` with the status part coloured, small status icons right.
- **Map markers**: circular badge with a pill label below (remaining capacity or stop number); active route = bright blue line with soft halo.
- **Detail card**: header → bordered **stat strip** (3 icon+value cells, e.g. ETA · price · temp zone) → bold heading → short text → full-width secondary button.
- **Filter bar**: labelled outlined dropdown chips + "Filters" button; search icon on the right.
- Calm, minimal, whitespace, one accent colour, hairline borders, no gradients.

## Colour

Primary blue ≈ `#2563EB` with a 50–900 scale; `bg` ≈ `#F5F7FB`, `surface` `#FFFFFF`; near-black blue-tinted text, muted grey for meta. WCAG AA everywhere, AAA for LINE body text. Status: success green, warning amber, danger red, info cyan, each with a soft tint; never colour alone (icon + label). **Temperature zones**: ambient grey, controlled teal, chilled sky, frozen indigo, each with an icon. Map: OSM tiles with a light/desaturated look (CSS filter on web, light style on mobile); keep attribution visible.

## Type, spacing, motion

- Clean sans with Japanese fallback ready for the optional `ja` locale; tabular numerals for price, ETA, distance, counts.
- Scale tokens `display, title, heading, body, meta, caption`. Densities: **LINE (elder)** body 18, heading 24, title 28, meta ≥ 15, buttons 56 tall · **Driver** body 16, meta ≥ 13, primary buttons 56 tall · **Admin** body 14, meta 12, dense tables allowed.
- Spacing 4/8; radius `sm 8, md 12, lg 16, xl 20, full`; shadows `sm/md/lg`. RN: `boxShadow` if RN ≥ 0.76 new architecture, else iOS shadow props + Android `elevation`.
- Motion 150–250 ms ease-out, bottom-sheet snap; respect reduced motion.

## Part 1: docs to write (`docs/design/`)

- **`design-system.md` + `tokens.md`**: principles, colour scales with hex + contrast ratios, semantic token table (name → Tailwind utility → RN key), type scales per density, spacing, radius, shadow, motion, icon set (one outline set, 20–24 px), and the component catalogue with states (default, pressed, disabled, loading, error, selected): Button, IconButton, TextField, SearchField, DropdownChip, FilterChip, StatusPill, TempZoneChip, Badge/Avatar, ListRow, StatStrip, Card, BottomSheet, TabBar, TopBar, Stepper, SuggestionCard (rank, reasons, price, saving), Timeline, QRCard, MapMarker + label pill, RouteLine, Toast, EmptyState, Skeleton, ConfirmDialog.
- **`line-mini-app.md`** (elder-first, 360–430 px): follow [line-mini-app-ux-rules.md](../design/line-mini-app-ux-rules.md). Per screen: purpose, ASCII wireframe, components, data fields, English copy as i18n keys (e.g. `book.what.title`), loading/empty/error/success states, endpoint. Screens: Home (rich-menu tiles Send · Track · Monthly space · Call us) · Book 1/4 What are you sending? (picture cards S/M/L/cage; cold yes/no → frozen/chilled/controlled; goods type icons) · Book 2/4 Where to? (recent recipients, saved addresses, new with mocked postal autofill) · Book 3/4 When? (Today/Tomorrow/date; "Pick up from my home +¥200" or "I'll drop it at a nearby spot") · Book 4/4 Confirm (SuggestionCard #1 pre-selected "Recommended", reasons, ETA window, large price, saving "¥420 cheaper than usual", "See other options (2)", one big "Book") · Done (big QR, time window, "We also sent this to your LINE", secondary "Cancel booking") · My shipments (list + status pills; detail with Timeline Booked → Picked up → At hub → On the way → Delivered, QR, cancel if allowed) · Monthly space (plan summary, weekday calendar, "Skip this day" with credit and cutoff, mock invoices) · Proxy booking. Errors kind and actionable ("That trip just filled up. Here are other options."). Layouts survive Japanese later: no fixed-width text, allow 30% longer strings.
- **`mobile-driver.md`**: full-screen map + draggable bottom sheet (peek/half/full; `@gorhom/bottom-sheet` only if compatible with the installed Expo SDK, per `frontend/mobile/AGENTS.md`), tab bar **Today · Scan · Notifications · Profile**, primary action above the safe area, targets ≥ 48 with `hitSlop`. Screens: Login (carrier-provisioned) · Today's run (map + ordered stops/legs, TRUCK/VAN badge, load per temp zone) · Stop detail (StatStrip ETA · count · temp) · Scan (camera; big banner ✓ accepted + next step / ✗ rejected + plain-language reason mapping) · Delivery proof (photo, location, confirm) · Offline queue (pending, sync state, conflicts) · Notifications · Profile (vehicle, body type, zones). Works in sunlight: high contrast, large banners, haptics.
- **`admin.md`** (≥ 1280 px first, usable at 768): left list + map + floating detail card. Screens: Dashboard (KPI tiles: avg fill outbound/return, empty-leg km vs baseline, bookings today, rejected scans, rural route-day loss avoided with Exh. 1 numbers; network map with legs coloured by fill) · Legs (table + filters) · Leg detail (capacity bars per zone, reservations hard/standard/standing, disrupt with confirm, `ops_manager`+) · Shipments · Rejected scans · Standing reservations · Phone booking (4-step flow, dense, `booked_by=ops`) · Settings (weights with live sum = 1.00, top-N 1–3, anchor share, release cutoff; `super_admin`) · Users and roles · Auth and security metrics · Audit log. Hide actions the role cannot use; the server still enforces it.

Shared rules: no third-party brand logos (vehicle brands are text); every component references tokens, no raw hex or magic numbers; every screen lists loading, empty and error states.

## Part 2: implement tokens (step S26; TDD)

1. Shared token source + generator + a test that the generated `theme.css` is up to date.
2. LINE and admin: Tailwind v4 + `@tailwindcss/vite` (already present), import the generated theme in `src/index.css`; smoke test renders a Button with `bg-primary`.
3. Mobile: `src/theme/` with `ThemeProvider`, `useTheme()`, `makeStyles(theme => StyleSheet.create(…))` (memoised per theme) and shadow helpers for iOS and Android; tests for both.
4. Do not restyle existing screens; only Button, Text and Card primitives per surface.
5. Lint, types, tests green in touched apps; update `CLAUDE.md` commands if you add `npm run tokens`.
