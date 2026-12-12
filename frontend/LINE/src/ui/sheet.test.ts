import { describe, expect, it } from "vitest";

import { nearestSnap, snapOffsets } from "./sheet";

describe("snapOffsets", () => {
  it("full is 0, half shows half the container, peek shows only the header", () => {
    expect(snapOffsets(800, 744, 152)).toEqual({ full: 0, half: 344, peek: 592 });
  });
  it("never lets peek exceed the sheet height", () => {
    const o = snapOffsets(100, 90, 152);
    expect(o.peek).toBeLessThanOrEqual(90);
    expect(o.peek).toBeGreaterThanOrEqual(o.half);
  });
});

describe("nearestSnap", () => {
  const o = { full: 0, half: 344, peek: 592 };
  it("picks the closest snap when released slowly", () => {
    expect(nearestSnap(300, 0, o)).toBe("half");
    expect(nearestSnap(560, 0, o)).toBe("peek");
    expect(nearestSnap(40, 0, o)).toBe("full");
  });
  it("a fast upward flick advances one snap, a fast downward flick retreats one", () => {
    expect(nearestSnap(500, -1.2, o)).toBe("half");
    expect(nearestSnap(200, 1.2, o)).toBe("peek");
  });
});
