import type { ShipmentStatus } from "./ui/StatusPill";

type Action = { label: string; next: ShipmentStatus; toast: string };

// The driver's only forward moves (CLAUDE.md state machine). Anything else is terminal here.
const driverActions: Partial<Record<ShipmentStatus, Action>> = {
  awaiting_pickup: { label: "Picked up", next: "picked_up", toast: "Marked as picked up" },
  picked_up: { label: "Delivered", next: "delivered", toast: "Marked as delivered" },
  in_transit: { label: "Delivered", next: "delivered", toast: "Marked as delivered" },
};

export const nextDriverAction = (status: ShipmentStatus): Action | null =>
  driverActions[status] ?? null;

export type Step = { label: string; time: string; state: "done" | "current" | "todo" };

const stages = ["Booked", "Driver assigned", "Picked up", "On the way", "Delivered"] as const;
// Index of the stage a status is currently at (stages.length = all done).
const stageOf: Partial<Record<ShipmentStatus, number>> = {
  reserved: 1,
  confirmed: 1,
  assigned: 2,
  awaiting_pickup: 2,
  picked_up: 3,
  in_transit: 3,
  delivered: stages.length,
};
const demoTimes = ["09:12", "09:40", "13:41"];

/** null when the shipment is off the happy path (bumped, cancelled, failed, exception, draft). */
export function trackingTimeline(status: ShipmentStatus, eta: string): Step[] | null {
  const at = stageOf[status];
  if (at === undefined) return null;
  return stages.map((label, i) => ({
    label,
    time: i < at ? (demoTimes[i] ?? "") : i === at && i === 3 ? `ETA ${eta}` : "",
    state: i < at ? "done" : i === at ? "current" : "todo",
  }));
}
