import { useState } from "react";

import {
  clock,
  dayClock,
  usePolled,
  type Order,
  type ShipmentDetail,
  useRoute,
} from "../shipments";
import { trackingTimeline } from "../shipment-flow";
import { Avatar } from "../ui/Avatar";
import { BottomSheet, type Snap } from "../ui/BottomSheet";
import { Button, IconButton } from "../ui/Button";
import { ArrowLeft, Check, Phone, Truck } from "../ui/icons";
import { MapMarker, RouteLine } from "../ui/map";
import { RouteMap } from "../ui/RouteMap";
import { cn } from "../ui/cn";
import { StatusPill } from "../ui/StatusPill";
import { TopBar } from "../ui/TopBar";

export function Tracking({ order, onBack }: { order: Order; onBack: () => void }) {
  const [snap, setSnap] = useState<Snap>("half");
  const data = usePolled(`/api/shipments/${order.id}`).data as ShipmentDetail | null;
  const status = data?.status ?? order.status;
  const route = useRoute(order.id);
  const times = Object.fromEntries((data?.timeline ?? []).map((t) => [t.status, clock(t.at)]));
  const steps = trackingTimeline(status, order.eta, times);
  return (
    <>
      <RouteMap route={route}>
        <RouteLine
          d="M90 150 C160 190 260 170 250 230 S190 320 130 330"
          remainingD="M250 230 C240 290 190 320 130 330"
        />
        <MapMarker x={250} y={230} icon={Truck} label="Driver" active />
        <MapMarker x={130} y={330} icon={Check} label="You" />
      </RouteMap>
      <TopBar
        title="Your delivery"
        leading={
          <IconButton label="Back" onClick={onBack}>
            <ArrowLeft size={22} strokeWidth={1.75} />
          </IconButton>
        }
      />
      <div className="pointer-events-none absolute inset-0">
        <BottomSheet
          title="Tracking"
          snap={snap}
          onSnapChange={setSnap}
          header={
            <div className="flex items-end justify-between gap-3">
              {steps && status !== "delivered" ? (
                <div>
                  <p className="text-meta text-fg-muted">Arriving by</p>
                  <p className="text-title font-bold tabular-nums">{order.eta}</p>
                </div>
              ) : (
                <span />
              )}
              <StatusPill status={status} />
            </div>
          }
        >
          <div className="space-y-5 px-4 pb-6 pt-1">
            {steps ? (
              <ol aria-label="Delivery timeline" className="space-y-0">
                {steps.map((s, i, all) => (
                  <li key={s.label} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-pill border-2",
                          s.state === "done" && "border-primary bg-primary text-on-primary",
                          s.state === "current" && "border-primary bg-surface",
                          s.state === "todo" && "border-border-strong bg-surface",
                        )}
                      >
                        {s.state === "done" ? (
                          <Check size={14} strokeWidth={3} aria-hidden="true" />
                        ) : null}
                        {s.state === "current" ? (
                          <span className="size-2.5 rounded-pill bg-primary" />
                        ) : null}
                      </span>
                      {i < all.length - 1 ? (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "my-1 w-0.5 flex-1",
                            s.state === "done" ? "bg-primary" : "bg-border",
                          )}
                        />
                      ) : null}
                    </div>
                    <div className="flex flex-1 items-baseline justify-between pb-5">
                      <span
                        className={cn(
                          "text-row",
                          s.state === "current"
                            ? "font-semibold"
                            : s.state === "todo"
                              ? "text-fg-muted"
                              : "",
                        )}
                      >
                        {s.label}
                      </span>
                      <span className="text-meta text-fg-muted tabular-nums">{s.time}</span>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-body text-fg-muted">
                This delivery is not on its way. Your support contact will follow up.
              </p>
            )}
            {data && (
              <ol aria-label="Route schedule" className="space-y-1">
                {data.legs.map((leg) => (
                  <li key={leg.departs_at + leg.from_name} className="flex justify-between gap-3">
                    <span>
                      {leg.from_name} → {leg.to_name}
                    </span>
                    <span className="text-meta text-fg-muted tabular-nums">
                      {dayClock(leg.departs_at)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            <div className="flex items-center gap-3 rounded-lg border border-border p-3">
              <Avatar name="Driver" />
              <div className="min-w-0 flex-1">
                <p className="text-row font-semibold">Your driver</p>
                <p className="text-meta text-fg-muted">
                  {order.ref} {"·"} {order.from}
                </p>
              </div>
              <Button variant="secondary" icon={<Phone size={18} strokeWidth={1.75} />}>
                Call
              </Button>
            </div>
          </div>
        </BottomSheet>
      </div>
    </>
  );
}
