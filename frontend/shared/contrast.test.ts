import { describe, expect, it } from "vitest";

import { tokens } from "./tokens";

type Color = keyof typeof tokens.color;

function resolve(name: Color): string {
  let v: string = tokens.color[name];
  for (let i = 0; i < 4; i++) {
    const m = /^var\(--color-([a-z0-9-]+)\)$/.exec(v);
    const ref = m?.[1] as Color | undefined;
    if (!ref) break;
    v = tokens.color[ref];
  }
  return v;
}

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function ratio(fg: Color, bg: Color): number {
  const [a, b] = [lum(resolve(fg)), lum(resolve(bg))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// Every text-on-background pair the components use must meet WCAG AA (4.5:1).
const pairs: [Color, Color][] = [
  ["fg", "canvas"],
  ["fg", "surface"],
  ["fg-muted", "surface"],
  ["fg-muted", "canvas"],
  ["fg-muted", "sunken"],
  ["on-primary", "primary"],
  ["on-primary", "primary-pressed"],
  ["primary-text", "surface"],
  ["primary-text", "primary-soft"],
  ["success-text", "success-soft"],
  ["warning-text", "warning-soft"],
  ["danger-text", "danger-soft"],
  ["info-text", "info-soft"],
  ["success-text", "surface"],
  ["warning-text", "surface"],
  ["danger-text", "surface"],
  ["on-danger", "danger"],
];

describe("token contrast (WCAG AA)", () => {
  for (const [fg, bg] of pairs) {
    it(`${fg} on ${bg} >= 4.5`, () => {
      expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("border is visible against surface (>= 1.2)", () => {
    expect(ratio("border", "surface")).toBeGreaterThanOrEqual(1.2);
  });
});
