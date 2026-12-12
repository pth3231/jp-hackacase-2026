// Source of truth. tokens.css mirrors it for Tailwind (tokens.test.ts fails on drift).
// shortcut: placeholder palette, replace via impeccable when the visual direction is set.
export const tokens = {
  color: {
    brand: "#0f766e",
    ink: "#111827",
    surface: "#ffffff",
    "zone-ambient": "#d97706",
    "zone-chilled": "#0284c7",
    "zone-frozen": "#4f46e5",
  },
} as const;
