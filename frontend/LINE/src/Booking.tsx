import { useEffect, useState, useRef, type SyntheticEvent } from "react";
import type { components } from "../../shared/api-types";
type Schema = components["schemas"];
type Leg = Schema["LegOut"];
type Body = Schema["BookingIn"];
const input = "block w-full rounded-lg border border-border-strong bg-surface p-3 text-fg";
const button = "w-full rounded-xl bg-primary p-3 font-bold text-on-primary disabled:opacity-50";
const date = (at: string) =>
  new Date(at).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "short",
    timeStyle: "short",
  });
function journeys(legs: Leg[]) {
  const result: { first: Leg; last: Leg }[] = [];
  for (const first of legs) {
    if (first.vehicle_kind !== "truck" || !first.available) continue;
    for (const last of legs) {
      if (last.trip_id === first.trip_id && last.departs_at >= first.departs_at && last.available)
        result.push({ first, last });
    }
  }
  return result;
}
export function Booking({ name, close }: { name: string; close: () => void }) {
  const [legs, setLegs] = useState<Leg[]>([]);
  const [hubs, setHubs] = useState<Schema["HubOut"][]>([]);
  const [recent, setRecent] = useState<Schema["ShipmentOut"][]>([]);
  const [choice, setChoice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [quote, setQuote] = useState<Schema["PriceOut"] | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const key = useRef("");
  useEffect(() => {
    let live = true;
    void Promise.all(
      ["legs", "shipments", "hubs"].map(async (p) => {
        const response = await fetch("/api/" + p);
        if (!response.ok) throw new Error();
        return (await response.json()) as unknown;
      }),
    )
      .then(([network, history, places]) => {
        if (live) {
          setLegs(network as Leg[]);
          setHubs(places as Schema["HubOut"][]);
          setRecent(history as Schema["ShipmentOut"][]);
        }
      })
      .catch(() => {
        if (live) setMessage("Could not load trips. Try again.");
      });
    return () => {
      live = false;
    };
  }, []);
  const routes = journeys(legs);
  const selected = routes[choice];
  function reset() {
    setQuote(null);
    setDuplicate(false);
    setMessage("");
    key.current = "";
  }
  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || busy) return;
    const form = new FormData(e.currentTarget);
    const field = (k: string) => {
      const value = form.get(k);
      return typeof value === "string" ? value : "";
    };
    const { first, last } = selected;
    const zone = first.capacity[0]?.temp_zone;
    if (!zone) return;
    const price: Schema["PriceIn"] = {
      trip_id: first.trip_id,
      origin_hub: first.from_hub,
      destination_hub: last.to_hub,
      first_mile: field("pickup")
        ? { mode: "van", stop_code: field("pickup") }
        : { mode: "self_drop" },
      last_mile: field("delivery")
        ? { mode: "van", stop_code: field("delivery") }
        : { mode: "hub_pickup" },
      temp_zone: zone,
      weight_kg: Number(field("weight")),
      volume_m3: Number(field("volume")),
      size: field("size") as Body["size"],
      goods: field("goods") as Body["goods"],
      quantity: Number(field("quantity")),
      reservation: field("reservation") === "hard" ? "hard" : "standard",
    };
    const body: Body = {
      ...price,
      business_name: field("business"),
      address: field("address"),
      description: field("description"),
      payment_method: field("payment") as Body["payment_method"],
      no_hazardous_goods: true,
      confirm_duplicate: duplicate,
    };
    if (!key.current) key.current = crypto.randomUUID();
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(quote ? "/api/shipments" : "/api/shipments/price", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key.current,
          ...(quote ? { "If-Price-Yen": String(quote.price_yen) } : {}),
        },
        body: JSON.stringify(quote ? body : price),
      });
      if (!res.ok) {
        const error = (await res.json()) as { detail?: unknown };
        if (error.detail === "PRICE_CHANGED") {
          reset();
          setMessage("Fare changed. Check the new price before confirming.");
          return;
        }
        if (error.detail === "POSSIBLE_DUPLICATE_ORDER") {
          setDuplicate(true);
          setMessage("A similar order already exists. Confirm only if you need another shipment.");
          return;
        }
        setMessage(
          typeof error.detail === "string"
            ? error.detail
            : "Check your shipment details and reservation type.",
        );
        return;
      }
      if (!quote) {
        setQuote((await res.json()) as Schema["PriceOut"]);
        return;
      }
      const placed = (await res.json()) as Schema["ShipmentDetailOut"];
      setRecent((old) => [placed, ...old.filter((x) => x.id !== placed.id)]);
      reset();
      setMessage("Booked " + placed.ref + " · ¥" + placed.price_yen.toLocaleString());
    } catch {
      setMessage("Connection interrupted. Retry without editing the order.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="h-full space-y-5 overflow-y-auto p-5 text-fg">
      <button onClick={close} className="font-semibold text-primary-text">
        ← Orders
      </button>
      <h1 className="text-title font-bold">Book transport</h1>
      {recent.length > 0 && (
        <section className="rounded-xl bg-surface p-3">
          <h2 className="font-semibold">My bookings</h2>
          {recent.map((r) => (
            <p key={r.id} className="border-t border-border py-2">
              {r.ref} · {r.status} · ¥{r.price_yen.toLocaleString()}
              <br />
              {date(r.pickup_at)} JST
            </p>
          ))}
        </section>
      )}
      <form onSubmit={(e) => void submit(e)} onChange={reset}>
        <fieldset disabled={busy} className="space-y-4">
          <label>
            Business name
            <input className={input} name="business" required maxLength={80} defaultValue={name} />
          </label>
          <label>
            Billing address
            <input className={input} name="address" maxLength={120} />
          </label>
          <label>
            Trip · Japan time
            <select
              className={input}
              value={choice}
              onChange={(e) => {
                setChoice(Number(e.target.value));
              }}
            >
              {routes.length === 0 && <option>No trips available</option>}
              {routes.map(({ first, last }, i) => (
                <option key={first.id + last.id} value={i}>
                  {first.vehicle} · {first.from_hub} → {last.to_hub} · {date(first.departs_at)} ·{" "}
                  {first.capacity[0]?.temp_zone}
                </option>
              ))}
            </select>
          </label>
          {selected && <p>Arrival {date(selected.last.arrives_at)} JST</p>}
          {(["pickup", "delivery"] as const).map((mode) => (
            <label key={mode}>
              Van {mode}
              <select className={input} name={mode} key={choice}>
                <option value="">Use hub</option>
                {hubs
                  .filter(
                    (h) =>
                      h.served_by ===
                      (mode === "pickup" ? selected?.first.from_hub : selected?.last.to_hub),
                  )
                  .map((h) => (
                    <option key={h.code} value={h.code}>
                      {h.name}
                    </option>
                  ))}
              </select>
            </label>
          ))}
          <label>
            Goods
            <input className={input} name="description" required maxLength={100} />
          </label>
          <label>
            Category
            <select className={input} name="goods">
              {["food", "medicine", "essentials", "general"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Size
            <select className={input} name="size">
              {["S", "M", "L", "cage", "pallet"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Quantity
            <input
              className={input}
              name="quantity"
              type="number"
              min="1"
              max="50"
              defaultValue="1"
              required
            />
          </label>
          <label>
            Total weight (kg)
            <input
              className={input}
              name="weight"
              type="number"
              min="0.001"
              step="0.001"
              required
            />
          </label>
          <label>
            Total volume (m³)
            <input
              className={input}
              name="volume"
              type="number"
              min="0.001"
              step="0.001"
              required
            />
          </label>
          <label>
            Reservation
            <select className={input} name="reservation">
              <option>standard</option>
              <option>hard</option>
            </select>
          </label>
          <label>
            Payment
            <select className={input} name="payment">
              <option value="cash">現金</option>
              <option value="card">カード</option>
              <option value="bank_transfer">振込</option>
            </select>
          </label>
          <label className="block">
            <input type="checkbox" required /> No hazardous goods or chemicals
          </label>
          {message && (
            <p role="status" className="rounded-lg bg-warning-soft p-3 text-warning-text">
              {message}
            </p>
          )}
          {quote && (
            <p>
              Estimated fare ¥{quote.price_yen.toLocaleString()} · Final price checked at booking
            </p>
          )}
          <button disabled={!selected} className={button}>
            {duplicate
              ? "Confirm repeat order"
              : quote
                ? "Confirm booking"
                : "Check price and availability"}
          </button>
        </fieldset>
      </form>
    </main>
  );
}
