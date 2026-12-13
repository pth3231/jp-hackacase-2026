import { useEffect, useState } from "react";

import type { components } from "../../shared/api-types";

type Schema = components["schemas"];
export type ShipmentDetail = Schema["ShipmentDetailOut"];
export type ShipmentRoute = Schema["ShipmentRouteOut"];

/** A shipment in the shape the list and the headers show. */
export type Order = {
  id: string;
  ref: string;
  from: string;
  to: string;
  status: Schema["ShipmentStatus"];
  eta: string;
  arrives: string; // the same moment, with its date
  pickupAt: string;
  price: number;
  saving: number;
};

export const clock = (at: string) =>
  new Date(at).toLocaleTimeString("ja-JP", {
    timeZone: "Asia/Tokyo",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Day and time in Japan, for anything that may not be today. */
export const dayClock = (at: string) =>
  new Date(at).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

export const toOrder = (s: Schema["ShipmentOut"]): Order => ({
  id: s.id,
  ref: s.ref,
  from: s.legs[0]?.from_name ?? "",
  to: s.legs[s.legs.length - 1]?.to_name ?? "",
  status: s.status,
  eta: clock(s.eta),
  arrives: s.eta,
  pickupAt: s.pickup_at,
  price: s.price_yen,
  saving: s.saving_yen,
});

// How often open screens re-read the server, so a driver's scan shows up on its own.
const REFRESH_MS = 5_000;

/** GET `url` now and every few seconds; a null url pauses. The last good data is kept on errors. */
export function usePolled(url: string | null): { data: unknown; failed: boolean } {
  const [state, setState] = useState<{ url: string; data: unknown; failed: boolean } | null>(null);

  useEffect(() => {
    if (url === null) return;
    let live = true;
    const load = () => {
      fetch(url)
        .then(async (res) => {
          if (!res.ok) throw new Error(String(res.status));
          const data: unknown = await res.json();
          if (live) setState({ url, data, failed: false });
        })
        .catch(() => {
          if (live)
            setState((old) => ({ url, data: old?.url === url ? old.data : null, failed: true }));
        });
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [url]);

  const current = state?.url === url ? state : null;
  return { data: current?.data ?? null, failed: current?.failed ?? false };
}

/** Month, day and time in Japan: enough for a list that spans a few days. */
export const shortClock = (at: string) =>
  new Date(at).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

// Kept while the page is open, never stored: each road lookup is billed and rate-limited.
const roads = new Map<string, ShipmentRoute>();

/** The stops and road route of one shipment. */
export function useRoute(id: string | undefined): ShipmentRoute | null {
  const [state, setState] = useState<{ id: string; route: ShipmentRoute } | null>(null);
  useEffect(() => {
    if (id === undefined || roads.has(id)) return;
    let live = true;
    fetch(`/api/shipments/${id}/route`)
      .then(async (res) => {
        if (!res.ok) return;
        const route = (await res.json()) as ShipmentRoute;
        if (!Array.isArray(route.stops)) return;
        // An answer without a road (Google busy) is asked for again next time.
        if (route.encoded_polyline) roads.set(id, route);
        if (live) setState({ id, route });
      })
      .catch(() => {
        // The drawn placeholder stays.
      });
    return () => {
      live = false;
    };
  }, [id]);
  if (id === undefined) return null;
  return roads.get(id) ?? (state?.id === id ? state.route : null);
}

export function routeSummary(route: ShipmentRoute | null): string {
  if (!route || route.distance_meters === null || route.duration === null) return "Route preview";
  const minutes = Math.round(parseInt(route.duration, 10) / 60);
  const hours = Math.floor(minutes / 60);
  const time = hours
    ? `${hours.toString()} hr ${(minutes % 60).toString()} min`
    : `${minutes.toString()} min`;
  return `${(route.distance_meters / 1000).toFixed(1)} km · ${time}`;
}
