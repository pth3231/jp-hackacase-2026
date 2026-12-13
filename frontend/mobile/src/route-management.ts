import type { components } from "../../shared/api-types";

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

export function defaultRouteDateRange(now: Date = new Date()): RouteDateRange {
  // A month back for history, two ahead because that is how far routes can be declared.
  const to = localDateValue(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 60, 12));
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

export function toManagedRoute(
  trip: components["schemas"]["DriverTripOut"],
  now: Date = new Date(),
): ManagedRoute {
  const first = trip.legs[0];
  const last = trip.legs.at(-1);
  const from = first?.from_name ?? "";
  const to = last?.to_name ?? "";
  // Japan is UTC+9 all year; shifting the clock avoids needing time-zone data on the phone.
  const departs = new Date(first ? Date.parse(first.departs_at) + 9 * 3_600_000 : now.getTime());
  return {
    id: trip.id,
    title: `${from} → ${to} · ${trip.vehicle}`,
    status: last && Date.parse(last.arrives_at) < now.getTime() ? "finished" : "open",
    date: departs.toISOString().slice(0, 10),
    from,
    to,
    stops: [from, ...trip.legs.map((leg) => leg.to_name)],
    orderRefs: trip.orders,
    km: trip.km,
  };
}
