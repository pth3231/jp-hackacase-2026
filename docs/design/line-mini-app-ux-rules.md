# LINE MINI App UX rules (elder-first)

Purpose: the UX rules every shipper screen must follow.
Status: draft · Last updated: 2026-12-12 · Related: [../context/product-decisions.md](../context/product-decisions.md)

Evidence: 64% of 65+ prefer the phone, 29% use apps weekly (Exh. 3).

- **English first** (C11), every string i18n-ready for an optional Japanese locale. Plain words: never show "leg", "pallet", "fill rate", "trunk" to shippers.
- Body text ≥ 18 px, headings ≥ 24 px, buttons ≥ 56 px tall and full width, contrast ≥ WCAG AA (aim for AAA on body text). One main action per screen.
- **Book in ≤ 4 screens:** What are you sending? (picture cards for size, cold yes/no) → Where to? (saved addresses / recent recipients) → When? (Today / Tomorrow / pick a date) → Confirm (the #1 suggestion pre-selected; "Other options" opens the other ≤ 2).
- Every screen has **Back** and **Call us**. Cancel is free until pickup, one button.
- **Proxy booking:** a family member can book for a parent's address; ops can book by phone in admin. Both are tagged `booked_by`.
- **Rich menu** (LINE Official Account), 4 big tiles: Send · Track · Monthly space · Call us.
- Confirmations are LINE messages in plain language with the QR and the date/time window.
- Nothing time-limited, no small links, no hidden gestures. Forms keep their state when the user goes back.
