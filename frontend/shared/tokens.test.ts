import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { nativeColor, tokens } from "./tokens";

const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

describe("tokens.css mirrors tokens.ts", () => {
  for (const [group, values] of Object.entries(tokens)) {
    for (const [name, value] of Object.entries(values)) {
      it(`--${group}-${name}: ${value}`, () => {
        expect(css).toContain(`--${group}-${name}: ${value};`);
      });
    }
  }
});

describe("nativeColor (React Native cannot resolve CSS var())", () => {
  it("has an entry for every colour and no var() reference", () => {
    expect(Object.keys(nativeColor)).toEqual(Object.keys(tokens.color));
    for (const value of Object.values(nativeColor))
      expect(value).not.toContain("var(");
  });

  it("resolves a semantic alias to its primitive", () => {
    expect(nativeColor.surface).toBe(tokens.color.white);
    expect(nativeColor.primary).toBe(tokens.color["blue-600"]);
  });
});
