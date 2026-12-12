import { describe, expect, it } from "vitest";

import { nextDriverAction, trackingTimeline } from "./shipment-flow";
import type { ShipmentStatus } from "./ui/StatusPill";

describe("nextDriverAction (only transitions listed in CLAUDE.md)", () => {
  it("awaiting_pickup -> picked_up", () => {
    expect(nextDriverAction("awaiting_pickup")?.next).toBe("picked_up");
  });

  it.each<ShipmentStatus>(["picked_up", "in_transit"])("%s -> delivered", (s) => {
    expect(nextDriverAction(s)?.next).toBe("delivered");
  });

  it.each<ShipmentStatus>([
    "draft",
    "reserved",
    "delivered",
    "cancelled",
    "bumped",
    "failed_pickup",
    "failed_delivery",
    "exception",
  ])("offers nothing from %s", (s) => {
    expect(nextDriverAction(s)).toBeNull();
  });
});

describe("trackingTimeline", () => {
  const states = (s: ShipmentStatus) => trackingTimeline(s, "15:20")?.map((x) => x.state);

  it("marks progress from the real status", () => {
    expect(states("awaiting_pickup")).toEqual(["done", "done", "current", "todo", "todo"]);
    expect(states("in_transit")).toEqual(["done", "done", "done", "current", "todo"]);
    expect(states("delivered")).toEqual(["done", "done", "done", "done", "done"]);
  });

  it.each<ShipmentStatus>(["bumped", "cancelled", "failed_delivery", "exception"])(
    "has no timeline for %s",
    (s) => {
      expect(trackingTimeline(s, "15:20")).toBeNull();
    },
  );
});
