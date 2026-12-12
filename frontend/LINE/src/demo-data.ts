// Synthetic demo data (the case, places and figures are fictional). Replace with API data later.
import type { ShipmentStatus } from "./ui/StatusPill";

export type Order = {
  id: string;
  ref: string;
  from: string;
  to: string;
  direction: "outbound" | "return";
  status: ShipmentStatus;
  eta: string;
  km: number;
  cod: number;
  zone: "ambient" | "chilled" | "frozen";
};

export const orders: Order[] = [
  {
    id: "1",
    ref: "KB-2041",
    from: "Kanazawa Hub",
    to: "Hakusan Pickup Spot",
    direction: "outbound",
    status: "awaiting_pickup",
    eta: "14:20",
    km: 12.4,
    cod: 8500,
    zone: "chilled",
  },
  {
    id: "2",
    ref: "KB-2042",
    from: "Hakusan Pickup Spot",
    to: "Kanazawa Hub",
    direction: "return",
    status: "in_transit",
    eta: "15:05",
    km: 12.4,
    cod: 0,
    zone: "ambient",
  },
  {
    id: "3",
    ref: "KB-2043",
    from: "Nonoichi Locker",
    to: "Kanazawa Hub",
    direction: "return",
    status: "delivered",
    eta: "11:40",
    km: 8.1,
    cod: 3200,
    zone: "ambient",
  },
  {
    id: "4",
    ref: "KB-2044",
    from: "Tsurugi Depot",
    to: "Hakusan Pickup Spot",
    direction: "outbound",
    status: "bumped",
    eta: "16:30",
    km: 21.7,
    cod: 0,
    zone: "frozen",
  },
];

export const yen = (n: number): string => `¥${n.toLocaleString("en-US")}`;
