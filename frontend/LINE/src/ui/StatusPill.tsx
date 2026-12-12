import { CircleAlert, CircleCheck, Clock, Package, Truck } from "./icons";
import type { LucideIcon } from "./icons";
import { toneSoft, toneText, type Tone } from "./tone";
import { cn } from "./cn";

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

const icons: Record<Tone, LucideIcon> = {
  neutral: Package,
  info: Truck,
  success: CircleCheck,
  warning: Clock,
  danger: CircleAlert,
};

export const statusTone = (s: ShipmentStatus): Tone => tones[s];

export const statusLabel = (s: ShipmentStatus): string => {
  const words = s.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function StatusPill({ status }: { status: ShipmentStatus }) {
  const tone = statusTone(status);
  const Icon = icons[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-meta font-semibold",
        toneSoft[tone],
        toneText[tone],
      )}
    >
      <Icon size={14} strokeWidth={2} aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
