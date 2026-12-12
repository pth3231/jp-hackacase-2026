import { useState } from "react";

import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { DropdownChip, FilterButton, FilterChip } from "../ui/Chip";
import { SearchInput } from "../ui/fields";
import { Package } from "../ui/icons";
import { ListRow } from "../ui/ListRow";
import { EmptyState, SkeletonRow } from "../ui/states";
import { StatusPill, type ShipmentStatus } from "../ui/StatusPill";

const all: ShipmentStatus[] = [
  "draft",
  "reserved",
  "awaiting_pickup",
  "in_transit",
  "delivered",
  "bumped",
  "failed_delivery",
  "cancelled",
];

/** Living style guide, open at #kit. Every component in every state. */
export function Kit() {
  const [on, setOn] = useState(true);
  return (
    <div className="h-full space-y-6 overflow-y-auto p-4 pb-12">
      <h1 className="text-title font-bold">kaeribin kit</h1>
      <Card>
        <h2 className="mb-3 text-heading font-semibold">Buttons</h2>
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
        </div>
      </Card>
      <Card>
        <h2 className="mb-3 text-heading font-semibold">Status pills</h2>
        <div className="flex flex-wrap gap-2">
          {all.map((s) => (
            <StatusPill key={s} status={s} />
          ))}
        </div>
      </Card>
      <Card>
        <h2 className="mb-3 text-heading font-semibold">Inputs and chips</h2>
        <div className="space-y-3">
          <SearchInput label="Search" placeholder="Search" />
          <div className="flex flex-wrap gap-2">
            <DropdownChip value="ETA" />
            <FilterChip
              selected={on}
              onClick={() => {
                setOn(!on);
              }}
            >
              Chilled
            </FilterChip>
            <FilterButton count={2} />
          </div>
        </div>
      </Card>
      <Card>
        <h2 className="mb-3 text-heading font-semibold">Rows, loading, empty</h2>
        <ul>
          <ListRow
            avatar={<Avatar name="Hakusan Pickup" />}
            title="Hakusan Pickup Spot"
            meta="0.5 km"
            status={{ text: "Open until 18:00", tone: "success" }}
          />
        </ul>
        <ul>
          <SkeletonRow />
        </ul>
        <EmptyState
          icon={Package}
          title="Nothing here yet"
          body="Orders you book will show up here."
        />
      </Card>
    </div>
  );
}
