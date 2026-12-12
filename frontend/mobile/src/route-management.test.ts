import { filterRoutes, type ManagedRoute } from "./route-management";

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
