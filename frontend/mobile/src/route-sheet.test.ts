import {
  nearestRouteSheetSnap,
  normalizeRouteSheetSnap,
  routeSheetSnapPoints,
} from "./route-sheet";

describe("route order sheet snap points", () => {
  const points = routeSheetSnapPoints(800, 48);

  test("keeps a visible handle when collapsed and snaps a quick upward drag to full", () => {
    expect(nearestRouteSheetSnap(points.full + 20, points)).toBe("full");
    expect(nearestRouteSheetSnap(points.collapsed - 12, points)).toBe("collapsed");
    expect(points.collapsed).toBe(800 - 280);
  });

  test("keeps a short drag at the nearest intermediate position", () => {
    expect(nearestRouteSheetSnap(points.half + 8, points)).toBe("half");
    expect(points.full).toBeLessThan(points.half);
    expect(points.half).toBeLessThan(points.collapsed);
  });

  test("can be pushed below collapsed until only the header shows, like Google Maps", () => {
    expect(points.minimized).toBe(800 - 100);
    expect(nearestRouteSheetSnap(points.minimized - 12, points)).toBe("minimized");
    expect(normalizeRouteSheetSnap("minimized")).toBe("minimized");
  });

  test("normalizes snap names left over from an older app session", () => {
    expect(normalizeRouteSheetSnap("peek")).toBe("collapsed");
    expect(normalizeRouteSheetSnap("half")).toBe("half");
    expect(normalizeRouteSheetSnap("full")).toBe("full");
  });
});
