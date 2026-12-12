import { useState } from "react";

import { yen, type Order } from "../demo-data";
import { Avatar } from "../ui/Avatar";
import { Button, IconButton } from "../ui/Button";
import { Card } from "../ui/Card";
import { ArrowLeft, Banknote, Clock, Phone, Ruler, Share2, Truck, Package } from "../ui/icons";
import { MapCanvas, MapMarker, RouteLine } from "../ui/map";
import { StatStrip } from "../ui/StatStrip";
import { StatusPill, type ShipmentStatus } from "../ui/StatusPill";
import { TopBar } from "../ui/TopBar";

const steps = [
  { label: "Picked up", status: "picked_up", toast: "Marked as picked up" },
  { label: "Delivered", status: "delivered", toast: "Marked as delivered" },
] as const;

export function DeliveryDetail({
  order,
  onBack,
  onTrack,
  onDone,
}: {
  order: Order;
  onBack: () => void;
  onTrack: () => void;
  onDone: (message: string) => void;
}) {
  const [step, setStep] = useState(
    order.status === "in_transit" || order.status === "picked_up" ? 1 : 0,
  );
  const [busy, setBusy] = useState(false);
  const current = steps[step];
  const status: ShipmentStatus =
    step === 0 ? order.status : (steps[step - 1]?.status ?? order.status);

  const advance = () => {
    if (!current) return;
    setBusy(true);
    // Stand-in for the scan/API round trip; resolves immediately in the demo.
    queueMicrotask(() => {
      setBusy(false);
      onDone(current.toast);
      setStep((s) => s + 1);
    });
  };

  return (
    <>
      <MapCanvas>
        <RouteLine
          d="M110 150 C150 210 230 190 250 260"
          remainingD="M180 195 C215 205 240 225 250 260"
        />
        <MapMarker x={110} y={150} icon={Package} label="Pickup" />
        <MapMarker x={250} y={260} icon={Truck} label={order.eta} active />
      </MapCanvas>
      <TopBar
        title={order.ref}
        leading={
          <IconButton label="Back to orders" onClick={onBack}>
            <ArrowLeft size={22} strokeWidth={1.75} />
          </IconButton>
        }
        trailing={
          <IconButton label="Customer tracking view" onClick={onTrack}>
            <Share2 size={20} strokeWidth={1.75} />
          </IconButton>
        }
      />
      <div className="absolute inset-x-0 bottom-tabbar z-sheet space-y-3 px-3 pb-3">
        <Card floating>
          <div className="mb-4 flex items-center gap-3">
            <Avatar name={order.to} size="lg" />
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-2 text-heading font-semibold">{order.to}</h2>
              <p className="truncate text-meta text-fg-muted">From {order.from}</p>
            </div>
            <StatusPill status={status} />
          </div>
          <StatStrip
            label="Stop details"
            items={[
              { icon: Clock, value: order.eta, label: "ETA" },
              { icon: Ruler, value: `${order.km.toFixed(1)} km`, label: "Distance" },
              { icon: Banknote, value: order.cod > 0 ? yen(order.cod) : "Prepaid", label: "COD" },
            ]}
          />
          <h3 className="mt-4 text-row font-semibold">Hand over at the pickup spot</h3>
          <p className="mt-1 text-body text-fg-muted">Scan the parcel QR, then confirm.</p>
          <div className="mt-4">
            <Button variant="secondary" full icon={<Phone size={20} strokeWidth={1.75} />}>
              Call customer
            </Button>
          </div>
        </Card>
        {current ? (
          <Button size="lg" full loading={busy} onClick={advance}>
            {current.label}
          </Button>
        ) : (
          <Button size="lg" full disabled>
            Delivered
          </Button>
        )}
      </div>
    </>
  );
}
