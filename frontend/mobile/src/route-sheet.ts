export type RouteSheetSnap = "collapsed" | "half" | "full";

export type RouteSheetSnapPoints = Record<RouteSheetSnap, number>;

export function normalizeRouteSheetSnap(snap: string): RouteSheetSnap {
  return snap === "full" || snap === "half" ? snap : "collapsed";
}

export function routeSheetSnapPoints(height: number, safeTop: number): RouteSheetSnapPoints {
  if (height <= 0) return { collapsed: 0, half: 0, full: 0 };

  const full = Math.min(height, safeTop + 8);
  const half = Math.max(full, Math.round(height * 0.46));
  const collapsed = Math.max(half, height - 280);
  return { collapsed, half, full };
}

export function nearestRouteSheetSnap(y: number, points: RouteSheetSnapPoints): RouteSheetSnap {
  const snaps: RouteSheetSnap[] = ["full", "half", "collapsed"];
  return snaps.reduce((nearest, snap) =>
    Math.abs(points[snap] - y) < Math.abs(points[nearest] - y) ? snap : nearest,
  );
}
