# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Shipper** (primary for this work): books space on published truck/van legs, both directions, in the LINE MINI App (`frontend/LINE`). Mostly one-handed phone use, outdoors, often in sunlight, often in a hurry.
- **Recipient / customer**: tracks a delivery from a LINE message (no app of their own).
- **Driver** (carrier side) uses `frontend/mobile`; **Admin** ops staff use `frontend/admin` (desktop, later). Both must be able to adopt the same visual language.

## Product Purpose
kaeribin (帰り便, "return trip") is an asset-light logistics platform that sells truck/van space on published routes, outbound and return, so trucks stop running empty. Success: a shipper finds a leg, books it atomically, and both shipper and recipient can follow the shipment to `delivered`.

## Capabilities and Constraints
- Stack is fixed (CLAUDE.md): React + TS + Vite, Tailwind v4 only, tokens in `frontend/shared`, no component library, no inline `style` props, no hard-coded hex in components, strict TypeScript.
- Shipment states: draft, reserved, confirmed, assigned, awaiting_pickup, picked_up, in_transit, delivered, plus cancelled, bumped, failed_pickup, failed_delivery, exception.
- Temperature zones: ambient, chilled, frozen. Reservation kinds: hard (guaranteed) and standard (bumpable).
- Decided with the user: English-only UI copy for now; light theme only, tokens dark-ready; web hero map is a styled SVG placeholder (no web map library yet), while native mobile order maps use Google Maps and Google Routes road geometry; icon set is lucide-react; system UI font stack with tabular numerals; tokens in `frontend/shared`, components in `frontend/LINE/src/ui`.
- All demo data in the UI is synthetic (the case, companies and figures are fictional).

## Brand Commitments (binding, from the user's brief)
One confident blue (~#2563EB, 50-900 scale) as the single accent; white cards on a cool light-gray app background (~#F5F7FB); distinct semantic status colours (green, amber, red, cyan); map-centric layout with floating cards; no third-party logos.

## Product Principles
1. The task is the screen: the next action is always one thumb-reach tap away.
2. Readable in sunlight: contrast over subtlety, numbers over decoration.
3. Status is never colour alone.
4. Return legs are first-class, not an afterthought.

## Accessibility & Inclusion
WCAG AA text contrast, touch targets at least 44x44px, safe-area insets respected, no hover-only affordances, reduced-motion honoured.
