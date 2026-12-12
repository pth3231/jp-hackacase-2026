import { nearestRouteSheetSnap, routeSheetSnapPoints } from "./route-sheet";

describe("route order sheet snap points", () => {
  const points = routeSheetSnapPoints(800, 48);

  test("snaps a quick upward drag to full and a downward drag to hidden", () => {
    expect(nearestRouteSheetSnap(points.full + 20, points)).toBe("full");
    expect(nearestRouteSheetSnap(points.hidden - 12, points)).toBe("hidden");
  });

  test("keeps a short drag at the nearest intermediate position", () => {
    expect(nearestRouteSheetSnap(points.half + 8, points)).toBe("half");
    expect(nearestRouteSheetSnap(points.peek - 8, points)).toBe("peek");
  });
});
