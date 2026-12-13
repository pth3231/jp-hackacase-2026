import {
  defaultRouteDateRange,
  filterRoutes,
  toManagedRoute,
  type ManagedRoute,
} from "./route-management";

const routes: ManagedRoute[] = [
  {
    id: "open-today",
    title: "Today's run",
    status: "open",
    date: "2026-12-13",
    from: "Shin-Kiba Cross-dock",
    to: "Tachikawa Hub",
    orderRefs: ["KB-2041"],
    stops: ["Shin-Kiba Cross-dock", "Tachikawa Hub"],
    km: 12.4,
  },
  {
    id: "finished-yesterday",
    title: "Return run",
    status: "finished",
    date: "2026-12-12",
    from: "Ome Base",
    to: "Shin-Kiba Cross-dock",
    orderRefs: ["KB-2043"],
    stops: ["Ome Base", "Shin-Kiba Cross-dock"],
    km: 8.1,
  },
  {
    id: "open-outside-range",
    title: "Older run",
    status: "open",
    date: "2026-11-30",
    from: "Okutama Depot",
    to: "Shin-Kiba Cross-dock",
    orderRefs: [],
    stops: ["Okutama Depot", "Shin-Kiba Cross-dock"],
    km: 21.7,
  },
];

describe("route management filters", () => {
  test("filters by route state and inclusive date range, newest first", () => {
    expect(
      filterRoutes(routes, "open", { from: "2026-12-12", to: "2026-12-13" }).map((r) => r.id),
    ).toEqual(["open-today"]);
    expect(
      filterRoutes(routes, "finished", { from: "2026-12-12", to: "2026-12-13" }).map((r) => r.id),
    ).toEqual(["finished-yesterday"]);
  });

  test("returns no routes for an inverted date range", () => {
    expect(filterRoutes(routes, "open", { from: "2026-12-14", to: "2026-12-12" })).toEqual([]);
  });
});

describe("real trips as history", () => {
  const trip = {
    id: "t",
    vehicle: "T-001",
    direction: "outbound" as const,
    km: 62.5,
    orders: ["KB-1"],
    legs: [
      // 06:00 on the 14th in Japan is still the 13th in UTC.
      {
        from_name: "新木場",
        to_name: "立川",
        departs_at: "2026-12-13T21:00:00Z",
        arrives_at: "2026-12-13T22:30:00Z",
      },
      {
        from_name: "立川",
        to_name: "青梅",
        departs_at: "2026-12-13T22:40:00Z",
        arrives_at: "2026-12-13T23:20:00Z",
      },
    ],
  };

  test("a trip keeps its Japan date, stops, distance and orders", () => {
    expect(toManagedRoute(trip, new Date("2026-12-13T23:00:00Z"))).toEqual({
      id: "t",
      title: "新木場 → 青梅 · T-001",
      status: "open",
      date: "2026-12-14",
      from: "新木場",
      to: "青梅",
      stops: ["新木場", "立川", "青梅"],
      orderRefs: ["KB-1"],
      km: 62.5,
    });
  });

  test("it is finished once the last stop is reached", () => {
    expect(toManagedRoute(trip, new Date("2026-12-13T23:21:00Z")).status).toBe("finished");
  });

  test("the default range looks back and ahead, so booked routes show", () => {
    expect(defaultRouteDateRange(new Date(2026, 11, 13, 12))).toEqual({
      from: "2026-11-13",
      to: "2027-02-11",
    });
  });
});
