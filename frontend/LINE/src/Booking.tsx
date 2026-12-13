import { useEffect, useState, useRef, type SyntheticEvent } from "react";
import type { components } from "../../shared/api-types";
type Schema = components["schemas"];
type Option = Schema["RouteOption"];
type Body = Schema["BookingIn"];
const input = "block w-full rounded-lg border border-border-strong bg-surface p-3 text-fg";
const button = "w-full rounded-xl bg-primary p-3 font-bold text-on-primary disabled:opacity-50";
const date = (at: string) =>
  new Date(at).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "short",
    timeStyle: "short",
  });
// Changing any of these asks a different question, so the routes found no longer answer it.
const SEARCHED = new Set(
  "origin destination ready zone size quantity weight volume goods reservation".split(" "),
);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tokyo" });
export function Booking({
  name,
  close,
  show,
}: {
  name: string;
  close: () => void;
  show?: (id: string) => void;
}) {
  const [routes, setRoutes] = useState<Option[] | null>(null);
  const [hubs, setHubs] = useState<Schema["HubOut"][]>([]);
  const [recent, setRecent] = useState<Schema["ShipmentOut"][]>([]);
  const [choice, setChoice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState("");
  const [message, setMessage] = useState("");
  const [quote, setQuote] = useState<Schema["PriceOut"] | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const key = useRef("");
  useEffect(() => {
    let live = true;
    void Promise.all(
      ["shipments", "hubs"].map(async (p) => {
        const response = await fetch("/api/" + p);
        if (!response.ok) throw new Error();
        return (await response.json()) as unknown;
      }),
    )
      .then(([history, places]) => {
        if (live) {
          setHubs(places as Schema["HubOut"][]);
          setRecent(history as Schema["ShipmentOut"][]);
        }
      })
      .catch(() => {
        if (live) setMessage("Could not load places. Try again.");
      });
    return () => {
      live = false;
    };
  }, []);
  const selected = routes?.[choice];
  const reader = (form: HTMLFormElement) => {
    const data = new FormData(form);
    return (k: string) => {
      const value = data.get(k);
      return typeof value === "string" ? value : "";
    };
  };
  const cargo = (field: (k: string) => string) => ({
    temp_zone: field("zone") as Body["temp_zone"],
    weight_kg: Number(field("weight")),
    volume_m3: Number(field("volume")),
    size: field("size") as Body["size"],
    goods: field("goods") as Body["goods"],
    quantity: Number(field("quantity")),
    reservation: field("reservation") === "hard" ? ("hard" as const) : ("standard" as const),
  });
  function reset() {
    setQuote(null);
    setDuplicate(false);
    setMessage("");
    setBooked("");
    key.current = "";
  }
  async function find(form: HTMLFormElement) {
    const field = reader(form);
    if (!["origin", "destination", "ready", "weight", "volume"].every((k) => field(k))) {
      setMessage("Choose both places, the date, the weight and the volume first.");
      return;
    }
    const query: Schema["SearchIn"] = {
      ...cargo(field),
      origin: field("origin"),
      destination: field("destination"),
      ready_date: field("ready"),
    };
    reset();
    setRoutes(null);
    setBusy(true);
    try {
      const res = await fetch("/api/shipments/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query),
      });
      if (!res.ok) {
        setMessage("Check your shipment details and reservation type.");
        return;
      }
      setRoutes((await res.json()) as Option[]);
      setChoice(0);
    } catch {
      setMessage("Could not search. Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || busy) return;
    const field = reader(e.currentTarget);
    const price: Schema["PriceIn"] = {
      trip_id: selected.trip_id,
      origin_hub: selected.origin_hub,
      destination_hub: selected.destination_hub,
      first_mile: selected.first_mile,
      last_mile: selected.last_mile,
      ...cargo(field),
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
      setBooked(placed.id);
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
      <form
        onSubmit={(e) => void submit(e)}
        onChange={(e) => {
          reset();
          const changed = e.target as unknown as HTMLInputElement;
          if (SEARCHED.has(changed.name)) setRoutes(null);
        }}
      >
        <fieldset disabled={busy} className="space-y-4">
          <label>
            Business name
            <input className={input} name="business" required maxLength={80} defaultValue={name} />
          </label>
          <label>
            Billing address
            <input className={input} name="address" maxLength={120} />
          </label>
          {(["origin", "destination"] as const).map((end) => (
            <label key={end} className="block">
              {end === "origin" ? "From" : "To"}
              <select className={input} name={end} required defaultValue="">
                <option value="">Choose a place</option>
                {hubs.map((h) => (
                  <option key={h.code} value={h.code}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label className="block">
            Ready date · Japan time
            <input className={input} name="ready" type="date" required defaultValue={today()} />
          </label>
          <label className="block">
            Temperature
            <select className={input} name="zone">
              <option value="ambient">ambient</option>
              <option value="controlled">controlled 10–20 °C</option>
              <option value="chilled">chilled 2–8 °C</option>
              <option value="frozen">frozen −18 °C</option>
            </select>
          </label>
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
          <button
            type="button"
            className={button}
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (form) void find(form);
            }}
          >
            Find routes
          </button>
          {routes?.length === 0 && <p>No route can carry this. Try another date or place.</p>}
          {routes?.map((r, i) => (
            <label
              key={r.trip_id}
              className="block rounded-xl border border-border-strong bg-surface p-3"
            >
              <input
                type="radio"
                name="route"
                checked={i === choice}
                onChange={() => {
                  setChoice(i);
                }}
              />{" "}
              ¥{r.price.price_yen.toLocaleString()}
              {r.legs.map((leg) => (
                <span key={leg.kind + leg.departs_at} className="block">
                  {date(leg.departs_at)} {leg.from_name} → {leg.to_name}
                  {leg.kind === "truck" ? "" : " (van)"}
                </span>
              ))}
              <span className="block">Arrives {date(r.legs.at(-1)?.arrives_at ?? "")} JST</span>
            </label>
          ))}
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
          {booked && show && (
            <button
              type="button"
              className={button}
              onClick={() => {
                show(booked);
              }}
            >
              Show QR code
            </button>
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
