import { useEffect, useState } from "react";

import type { components } from "../../shared/api-types";

type Schema = components["schemas"];
export type ShipmentDetail = Schema["ShipmentDetailOut"];

/** A shipment in the shape the list and the headers show. */
export type Order = {
  id: string;
  ref: string;
  from: string;
  to: string;
  status: Schema["ShipmentStatus"];
  eta: string;
  arrives: string; // the same moment, with its date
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
