export type ManagedRouteStatus = "open" | "finished";

export type ManagedRoute = {
  id: string;
  title: string;
  status: ManagedRouteStatus;
  date: string;
  from: string;
  to: string;
  orderRefs: string[];
  stops: string[];
  km: number;
};

export type RouteDateRange = {
  from: string;
  to: string;
};

function localDateValue(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, "0");
  const month = (date.getMonth() + 1).toString().padStart(2, "0");
  const day = date.getDate().toString().padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateOffset(days: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localDateValue(date);
}

export function defaultRouteDateRange(now: Date = new Date()): RouteDateRange {
  const to = localDateValue(now);
  const fromDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30, 12);
  return { from: localDateValue(fromDate), to };
}

export function filterRoutes(
  routes: readonly ManagedRoute[],
  status: ManagedRouteStatus,
  range: RouteDateRange,
): ManagedRoute[] {
  if (range.from > range.to) return [];
  return routes
    .filter(
      (route) => route.status === status && route.date >= range.from && route.date <= range.to,
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export const demoRoutes: ManagedRoute[] = [
  {
    id: "kanazawa-east",
    title: "Kanazawa · East loop",
    status: "open",
    date: dateOffset(0),
    from: "Kanazawa Hub",
    to: "Tsurugi Depot",
    orderRefs: ["KB-2041", "KB-2042", "KB-2044"],
    stops: ["Kanazawa Hub", "Hakusan Pickup Spot", "Nonoichi Locker", "Tsurugi Depot"],
    km: 34.2,
  },
  {
    id: "hakusan-morning",
    title: "Hakusan · Morning delivery",
    status: "open",
    date: dateOffset(-2),
    from: "Kanazawa Hub",
    to: "Hakusan Pickup Spot",
    orderRefs: ["KB-2038", "KB-2039"],
    stops: ["Kanazawa Hub", "Hakusan Pickup Spot"],
    km: 12.4,
  },
  {
    id: "nonoichi-return",
    title: "Nonoichi · Return run",
    status: "finished",
    date: dateOffset(-1),
    from: "Nonoichi Locker",
    to: "Kanazawa Hub",
    orderRefs: ["KB-2043"],
    stops: ["Nonoichi Locker", "Kanazawa Hub"],
    km: 8.1,
  },
  {
    id: "kanazawa-evening",
    title: "Kanazawa · Evening loop",
    status: "finished",
    date: dateOffset(-8),
    from: "Kanazawa Hub",
    to: "Tsurugi Depot",
    orderRefs: ["KB-2028", "KB-2030"],
    stops: ["Kanazawa Hub", "Hakusan Pickup Spot", "Tsurugi Depot"],
    km: 29.6,
  },
];
