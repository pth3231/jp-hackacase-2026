import { QRCodeSVG } from "qrcode.react";

import { usePolled, type Order, type ShipmentDetail } from "../shipments";
import { Avatar } from "../ui/Avatar";
import { IconButton } from "../ui/Button";
import { Card } from "../ui/Card";
import { ArrowLeft, Banknote, Clock, Share2, Truck, Package } from "../ui/icons";
import { MapCanvas, MapMarker, RouteLine } from "../ui/map";
import { StatStrip } from "../ui/StatStrip";
import { StatusPill } from "../ui/StatusPill";
import { TopBar } from "../ui/TopBar";

export function DeliveryDetail({
  order,
  onBack,
  onTrack,
}: {
  order: Order;
  onBack: () => void;
  onTrack: () => void;
}) {
  const data = usePolled(`/api/shipments/${order.id}`).data as ShipmentDetail | null;
  const status = data?.status ?? order.status;
  // Nothing left to scan once it has arrived or was called off.
  const token = status === "delivered" || status === "cancelled" ? null : data?.qr_token;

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
      <div className="absolute inset-x-0 bottom-tabbar z-sheet max-h-3/4 overflow-y-auto px-3 pb-3">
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
              { icon: Banknote, value: `¥${order.price.toLocaleString()}`, label: "Fare" },
              { icon: Package, value: `¥${order.saving.toLocaleString()}`, label: "Saved" },
            ]}
          />
          {token && (
            <>
              <h3 className="mt-4 text-row font-semibold">Show this QR to the driver</h3>
              <QRCodeSVG
                value={token}
                size={208}
                marginSize={2}
                title={`Parcel QR for ${order.ref}`}
                className="mx-auto mt-3"
              />
            </>
          )}
        </Card>
      </div>
    </>
  );
}
