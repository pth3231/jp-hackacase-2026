export type RouteSheetSnap = "hidden" | "peek" | "half" | "full";

export type RouteSheetSnapPoints = Record<RouteSheetSnap, number>;

export function routeSheetSnapPoints(height: number, safeTop: number): RouteSheetSnapPoints {
  if (height <= 0) return { hidden: 0, peek: 0, half: 0, full: 0 };

  const full = Math.min(height, safeTop + 8);
  const half = Math.max(full, Math.round(height * 0.46));
  const peek = Math.max(half, height - 188);
  return { hidden: height, peek, half, full };
}

export function nearestRouteSheetSnap(y: number, points: RouteSheetSnapPoints): RouteSheetSnap {
  const snaps: RouteSheetSnap[] = ["full", "half", "peek", "hidden"];
  return snaps.reduce((nearest, snap) =>
    Math.abs(points[snap] - y) < Math.abs(points[nearest] - y) ? snap : nearest,
  );
}
