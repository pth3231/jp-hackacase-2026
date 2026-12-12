// Source of truth. tokens.css mirrors it for Tailwind (tokens.test.ts fails on drift).
// Primitives are raw scales; semantic aliases reference them via var(). Components use ONLY semantic
// names (bg-surface, text-fg, bg-primary ...). A dark theme later overrides the semantic block under
// [data-theme="dark"] in tokens.css; no component changes.
const v = (name: string) => `var(--color-${name})`;

export const tokens = {
  color: {
    // --- primitives ---
    white: "#ffffff",
    "blue-50": "#eff5ff",
    "blue-100": "#dbe8fe",
    "blue-200": "#bfd6fe",
    "blue-300": "#93b8fc",
    "blue-400": "#5e92f8",
    "blue-500": "#3b73f0",
    "blue-600": "#2563eb",
    "blue-700": "#1d4fd8",
    "blue-800": "#1e40af",
    "blue-900": "#1e3a8a",
    "ink-50": "#f5f7fb",
    "ink-100": "#edf1f7",
    "ink-200": "#e1e7f0",
    "ink-300": "#c9d2e0",
    "ink-400": "#94a0b8",
    "ink-500": "#5b677e",
    "ink-600": "#465168",
    "ink-700": "#344057",
    "ink-800": "#1f2a40",
    "ink-900": "#0f1829",
    "green-50": "#ecfdf3",
    "green-600": "#16a34a",
    "green-700": "#15803d",
    "amber-50": "#fff7e6",
    "amber-500": "#f59e0b",
    "amber-800": "#92400e",
    "red-50": "#fef0f0",
    "red-600": "#dc2626",
    "red-700": "#b91c1c",
    "cyan-50": "#ecfaff",
    "cyan-600": "#0891b2",
    "cyan-800": "#155e75",
    // --- semantic ---
    canvas: v("ink-50"),
    surface: v("white"),
    sunken: v("ink-100"),
    fg: v("ink-900"),
    "fg-muted": v("ink-500"),
    border: v("ink-200"),
    "border-strong": v("ink-300"),
    scrim: "rgb(15 24 41 / 0.4)",
    primary: v("blue-600"),
    "primary-pressed": v("blue-700"),
    "primary-soft": v("blue-50"),
    "primary-text": v("blue-700"),
    "on-primary": v("white"),
    success: v("green-600"),
    "success-soft": v("green-50"),
    "success-text": v("green-700"),
    warning: v("amber-500"),
    "warning-soft": v("amber-50"),
    "warning-text": v("amber-800"),
    danger: v("red-600"),
    "danger-soft": v("red-50"),
    "danger-text": v("red-700"),
    "on-danger": v("white"),
    info: v("cyan-600"),
    "info-soft": v("cyan-50"),
    "info-text": v("cyan-800"),
    // --- map (light, desaturated so the route and markers carry the colour) ---
    "map-land": "#eef2f7",
    "map-park": "#e3eee6",
    "map-water": "#d6e4f2",
    "map-road": "#ffffff",
    "map-road-edge": "#dde4ee",
    "map-label": v("ink-400"),
    "route-glow": "rgb(37 99 235 / 0.28)",
    // --- temperature zones (CLAUDE.md) ---
    "zone-ambient": "#d97706",
    "zone-chilled": "#0284c7",
    "zone-frozen": "#4f46e5",
  },
  radius: {
    sm: "0.5rem",
    md: "0.75rem",
    lg: "1rem",
    xl: "1.25rem",
    pill: "9999px",
  },
  shadow: {
    card: "0 1px 2px rgb(15 24 41 / 0.06), 0 6px 20px -6px rgb(15 24 41 / 0.14)",
    float:
      "0 2px 4px rgb(15 24 41 / 0.08), 0 14px 32px -10px rgb(15 24 41 / 0.22)",
    sheet:
      "0 -4px 8px rgb(15 24 41 / 0.04), 0 -14px 36px -10px rgb(15 24 41 / 0.2)",
    marker: "0 2px 6px rgb(15 24 41 / 0.22)",
  },
  font: {
    sans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  },
  text: {
    title: "1.5rem",
    "title--line-height": "1.875rem",
    heading: "1.125rem",
    "heading--line-height": "1.5rem",
    row: "1rem",
    "row--line-height": "1.375rem",
    body: "0.9375rem",
    "body--line-height": "1.375rem",
    meta: "0.8125rem",
    "meta--line-height": "1.125rem",
    caption: "0.75rem",
    "caption--line-height": "1rem",
  },
  spacing: {
    tap: "2.75rem",
    topbar: "4.5rem",
    tabbar: "4rem",
    row: "4.5rem",
    inset: "0.75rem",
    nudge: "0.25rem",
  },
  container: {
    shell: "26.875rem",
  },
  z: {
    map: "0",
    sheet: "20",
    bar: "30",
    toast: "50",
  },
  ease: {
    out: "cubic-bezier(0.16, 1, 0.3, 1)",
  },
  duration: {
    press: "100ms",
    fade: "180ms",
    sheet: "320ms",
  },
} as const;

// Native (React Native) cannot resolve CSS var(); this is `tokens.color` with every alias resolved.
const resolveColor = (value: string): string => {
  const name = /^var\(--color-(.+)\)$/.exec(value)?.[1];
  return name === undefined
    ? value
    : resolveColor(tokens.color[name as keyof typeof tokens.color]);
};

export const nativeColor = Object.fromEntries(
  Object.entries(tokens.color).map(([k, value]) => [k, resolveColor(value)]),
) as Record<keyof typeof tokens.color, string>;
