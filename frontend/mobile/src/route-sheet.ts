export type RouteSheetSnap = "minimized" | "collapsed" | "half" | "full";

export type RouteSheetSnapPoints = Record<RouteSheetSnap, number>;

export function normalizeRouteSheetSnap(snap: string): RouteSheetSnap {
  return snap === "full" || snap === "half" || snap === "minimized" ? snap : "collapsed";
}

export function routeSheetSnapPoints(height: number, safeTop: number): RouteSheetSnapPoints {
  if (height <= 0) return { minimized: 0, collapsed: 0, half: 0, full: 0 };

  const full = Math.min(height, safeTop + 8);
  const half = Math.max(full, Math.round(height * 0.46));
  const collapsed = Math.max(half, height - 280);
  // Only the handle and header stay on screen.
  const minimized = Math.max(collapsed, height - 100);
  return { minimized, collapsed, half, full };
}

export function nearestRouteSheetSnap(y: number, points: RouteSheetSnapPoints): RouteSheetSnap {
  const snaps: RouteSheetSnap[] = ["full", "half", "collapsed", "minimized"];
  return snaps.reduce((nearest, snap) =>
    Math.abs(points[snap] - y) < Math.abs(points[nearest] - y) ? snap : nearest,
  );
}
