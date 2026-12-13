// Shipment domain shared by the web (LINE) and native (mobile) apps: one source of truth.
export type Tone = "neutral" | "info" | "success" | "warning" | "danger";

// Shipment state machine (CLAUDE.md). Keep in step with the backend states.
export type ShipmentStatus =
  | "draft"
  | "reserved"
  | "confirmed"
  | "assigned"
  | "awaiting_pickup"
  | "picked_up"
  | "in_transit"
  | "delivered"
  | "cancelled"
  | "bumped"
  | "failed_pickup"
  | "failed_delivery"
  | "exception";

const tones: Record<ShipmentStatus, Tone> = {
  draft: "neutral",
  reserved: "info",
  confirmed: "info",
  assigned: "info",
  awaiting_pickup: "warning",
  picked_up: "info",
  in_transit: "info",
  delivered: "success",
  cancelled: "danger",
  bumped: "warning",
  failed_pickup: "danger",
  failed_delivery: "danger",
  exception: "danger",
};

export const statusTone = (s: ShipmentStatus): Tone => tones[s];

export const statusLabel = (s: ShipmentStatus): string => {
  const words = s.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

type Action = { label: string; next: ShipmentStatus; toast: string };

// The driver's only forward moves (CLAUDE.md state machine). Anything else is terminal here.
const driverActions: Partial<Record<ShipmentStatus, Action>> = {
  awaiting_pickup: {
    label: "Picked up",
    next: "picked_up",
    toast: "Marked as picked up",
  },
  picked_up: {
    label: "Delivered",
    next: "delivered",
    toast: "Marked as delivered",
  },
  in_transit: {
    label: "Delivered",
    next: "delivered",
    toast: "Marked as delivered",
  },
};

export const nextDriverAction = (status: ShipmentStatus): Action | null =>
  driverActions[status] ?? null;

export type Step = {
  label: string;
  time: string;
  state: "done" | "current" | "todo";
};

const stages = [
  "Booked",
  "Driver assigned",
  "Picked up",
  "On the way",
  "Delivered",
] as const;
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
// The status whose logged time each stage shows.
const stageStatus: ShipmentStatus[] = [
  "reserved",
  "assigned",
  "picked_up",
  "in_transit",
  "delivered",
];

/** null when the shipment is off the happy path (bumped, cancelled, failed, exception, draft). */
export function trackingTimeline(
  status: ShipmentStatus,
  eta: string,
  times: Partial<Record<ShipmentStatus, string>> = {},
): Step[] | null {
  const at = stageOf[status];
  if (at === undefined) return null;
  return stages.map((label, i) => ({
    label,
    time:
      i < at
        ? (times[stageStatus[i] ?? status] ?? "")
        : i === at && i === 3
          ? `ETA ${eta}`
          : "",
    state: i < at ? "done" : i === at ? "current" : "todo",
  }));
}

export const yen = (n: number): string => `¥${n.toLocaleString("en-US")}`;
