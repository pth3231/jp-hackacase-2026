import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { tokens } from "./tokens";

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
