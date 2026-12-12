import { CircleAlert, CircleCheck, Clock, Package, Truck } from "./icons";
import type { LucideIcon } from "./icons";
import { toneSoft, toneText, type Tone } from "./tone";
import { cn } from "./cn";

export type { ShipmentStatus } from "../../../shared/shipment";
import { statusLabel, statusTone, type ShipmentStatus } from "../../../shared/shipment";

const icons: Record<Tone, LucideIcon> = {
  neutral: Package,
  info: Truck,
  success: CircleCheck,
  warning: Clock,
  danger: CircleAlert,
};

export { statusLabel, statusTone };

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
