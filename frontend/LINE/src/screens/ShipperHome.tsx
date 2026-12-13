import { useState } from "react";

import type { Order } from "../shipments";
import { Avatar } from "../ui/Avatar";
import { BottomSheet, type Snap } from "../ui/BottomSheet";
import { ChipRow, DropdownChip, FilterButton, FilterChip } from "../ui/Chip";
import { SearchInput } from "../ui/fields";
import { Bell, Package, Truck } from "../ui/icons";
import { IconButton } from "../ui/Button";
import { ListRow } from "../ui/ListRow";
import { MapCanvas, MapMarker } from "../ui/map";
import { EmptyState, SkeletonRow } from "../ui/states";
import { statusLabel, statusTone } from "../ui/StatusPill";
import { TopBar } from "../ui/TopBar";

// Stylised map: positions are decoration, not geography.
const pins: [number, number][] = [
  [250, 260],
  [150, 300],
  [100, 190],
  [300, 170],
];

export function ShipperHome({
  orders,
  onOpen,
  book,
  failed = false,
}: {
  orders: Order[] | null;
  failed?: boolean;
  book?: () => void;
  onOpen: (o: Order) => void;
}) {
  const [snap, setSnap] = useState<Snap>("half");
  const [q, setQ] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  const shown = (orders ?? []).filter(
    (o) =>
      (!onlyActive || o.status !== "delivered") &&
      `${o.ref} ${o.from} ${o.to}`.toLowerCase().includes(q.trim().toLowerCase()),
  );

  return (
    <>
      <MapCanvas>
        {(orders ?? []).map((o, i) => {
          const [x, y] = pins[i] ?? [200, 400];
          return (
            <MapMarker
              key={o.id}
              x={x}
              y={y}
              icon={o.saving > 0 ? Package : Truck}
              label={o.eta}
              active={i === 0}
            />
          );
        })}
      </MapCanvas>
      <TopBar
        title="Today"
        trailing={
          <IconButton label="Notifications">
            <Bell size={22} strokeWidth={1.75} />
          </IconButton>
        }
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 bottom-tabbar">
        <BottomSheet
          title="Orders"
          snap={snap}
          onSnapChange={setSnap}
          header={
            <div className="space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="text-heading font-semibold">Orders</h2>
                <span className="text-meta text-fg-muted tabular-nums">
                  {orders ? `${shown.length.toString()} shown` : "Loading"}
                </span>
              </div>
              {book && (
                <button
                  className="w-full rounded-xl bg-primary p-3 font-bold text-on-primary"
                  onClick={book}
                >
                  Book transport
                </button>
              )}
              <SearchInput
                label="Search orders"
                placeholder="Search by ref or place"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                }}
              />
            </div>
          }
        >
          <div className="sticky top-0 z-10 space-y-2 border-b border-border bg-surface px-4 pb-3">
            <ChipRow label="Show me:">
              <FilterChip
                selected={!onlyActive}
                onClick={() => {
                  setOnlyActive(false);
                }}
              >
                All
              </FilterChip>
              <FilterChip
                selected={onlyActive}
                onClick={() => {
                  setOnlyActive(true);
                }}
              >
                Active
              </FilterChip>
            </ChipRow>
            <ChipRow label="Sort by:">
              <DropdownChip value="ETA" />
              <FilterButton />
            </ChipRow>
          </div>
          {failed && (
            <p role="alert" className="px-4 py-3 text-body text-fg-muted">
              Could not load your orders.
            </p>
          )}
          {orders === null && !failed ? (
            <ul>
              {[0, 1, 2].map((k) => (
                <SkeletonRow key={k} />
              ))}
            </ul>
          ) : orders === null ? null : shown.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No orders match"
              body="Try a different search or clear the filter."
            />
          ) : (
            <ul className="divide-y divide-border">
              {shown.map((o) => (
                <ListRow
                  key={o.id}
                  avatar={<Avatar name={o.to} />}
                  title={`${o.ref} · ${o.to}`}
                  meta={`¥${o.price.toLocaleString()}${o.saving > 0 ? ` · saved ¥${o.saving.toLocaleString()}` : ""}`}
                  status={{ text: statusLabel(o.status), tone: statusTone(o.status) }}
                  trailing={<span className="text-meta font-semibold tabular-nums">{o.eta}</span>}
                  onClick={() => {
                    onOpen(o);
                  }}
                />
              ))}
            </ul>
          )}
        </BottomSheet>
      </div>
    </>
  );
}
