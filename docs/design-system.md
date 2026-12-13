# Design system

Light, map-centric, mobile-first. One blue accent; status colours are separate. Source: `frontend/shared/tokens.ts` (mirrored in `tokens.css`, drift fails `tokens.test.ts`). Components: `frontend/LINE/src/ui`. Living kit: run the LINE app and open `#kit`.

## Tokens

- **Primitives**: `blue-50..900`, `ink-50..900` (cool gray), `green`, `amber`, `red`, `cyan`. Never used in components.
- **Semantic** (what components use): `canvas`, `surface`, `sunken`, `fg`, `fg-muted`, `border`, `primary(-pressed/-soft/-text)`, `on-primary`, `success|warning|danger|info` each with `-soft` and `-text`, `map-*`, `route-glow`, zone colours.
- **Shape and depth**: radius `sm 8 / md 12 / lg 16 / xl 20 / pill`; shadows `card`, `float`, `sheet`, `marker`.
- **Type**: system sans, scale `title 24 / heading 18 / row 16 / body 15 / meta 13 / caption 12`; numbers use `tabular-nums`.
- **Layout**: `tap` (44px), `topbar`, `tabbar`; z `map 0 / sheet 20 / bar 30 / toast 50`; motion `ease-out` (expo), `press 100ms / fade 180ms / sheet 320ms` (zeroed under reduced motion).
- Contrast: `contrast.test.ts` asserts every text/background pair is AA (4.5:1).

## Dark theme later

Override only the semantic colours under `[data-theme="dark"]` (see the note at the end of `tokens.css`). Components reference semantic names only, so they do not change.

## Components

Button (primary / secondary / ghost / danger, md / lg, loading, disabled), IconButton, SearchInput, DropdownChip, FilterChip, FilterButton, ChipRow, StatusPill (shipment state to tone + icon + label), Avatar, ListRow, StatStrip, Card, BottomSheet (peek / half / full, drag, keyboard), TabBar, TopBar, MapCanvas / MapMarker / RouteLine, Skeleton, EmptyState, Spinner, Toast + `useToast`. One icon set: lucide (outline), imported only via `ui/icons.ts`.

## Admin reuse

1. Import the same `tokens.css` into `frontend/admin/src/index.css`; no new colours.
2. Move `ui/` to `frontend/shared/ui` (or copy) when Admin needs it: the components have no app imports. Admin may add shadcn/ui on top, themed from the same tokens.
3. At `>=1024px` replace the bottom sheet and tab bar with a **sidebar (left) + content** layout: the sheet's list becomes a fixed 360-400px panel beside the map, `TabBar` items become sidebar nav, `TopBar` becomes a page header. Detail cards dock in a right-hand panel instead of floating.
4. Keep the rules: status is never colour alone, 44px targets on touch, AA contrast, no inline styles, roles enforced on the server.

## Known gaps

The web map uses the Google Maps JavaScript API when `VITE_GOOGLE_MAPS_API_KEY` is set and a drawn placeholder otherwise. Road geometry comes from the server's Google Routes call; the server key never reaches a browser, and route content is not stored. Native mobile Orders uses Google Maps with SDK keys from local Expo build variables, and its map line is still the fixed Okutama demo route. Do not fetch volunteer OpenStreetMap tiles. Dropdown menus (the chip is only the trigger) and a dark theme are not built.
