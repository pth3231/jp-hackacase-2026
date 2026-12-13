import { useEffect, useState, useRef, type SyntheticEvent } from "react";
import type { components } from "../../shared/api-types";
type Schema = components["schemas"];
type Option = Schema["RouteOption"];
type Body = Schema["BookingIn"];
const input = "block min-h-14 w-full rounded-lg border border-border-strong bg-surface p-3 text-fg";
const button =
  "min-h-14 w-full rounded-xl bg-primary p-3 font-bold text-on-primary disabled:opacity-50";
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
  const [choice, setChoice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [booked, setBooked] = useState("");
  const [message, setMessage] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const key = useRef("");
  const found = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    void fetch("/api/hubs")
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const places = (await response.json()) as Schema["HubOut"][];
        if (live) setHubs(places);
      })
      .catch(() => {
        if (live) setMessage("Could not load places. Try again.");
      });
    return () => {
      live = false;
    };
  }, []);
  // The results open below the button that asked for them: bring them into view.
  useEffect(() => {
    // jsdom has no layout, so no scrollIntoView.
    if (found.current && "scrollIntoView" in HTMLElement.prototype)
      found.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [routes]);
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
    const body: Body = {
      trip_id: selected.trip_id,
      origin_hub: selected.origin_hub,
      destination_hub: selected.destination_hub,
      first_mile: selected.first_mile,
      last_mile: selected.last_mile,
      ...cargo(field),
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
      const res = await fetch("/api/shipments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": key.current,
          // The server refuses if the fare is no longer the one shown.
          "If-Price-Yen": String(selected.price.price_yen),
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const error = (await res.json()) as { detail?: unknown };
        if (error.detail === "PRICE_CHANGED") {
          reset();
          setRoutes(null);
          setMessage("The fare changed. Find routes again to see the new price.");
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
      const placed = (await res.json()) as Schema["ShipmentDetailOut"];
      reset();
      setBooked(placed.id);
      setMessage("Booked " + placed.ref + " · ¥" + placed.price_yen.toLocaleString());
      show?.(placed.id);
    } catch {
      setMessage("Connection interrupted. Retry without editing the order.");
    } finally {
      setBusy(false);
    }
  }
  const bases = hubs.filter((h) => h.kind !== "van_stop");
  const orphans = hubs.filter(
    (h) => h.kind === "van_stop" && !bases.some((b) => b.code === h.served_by),
  );
  const places = [
    ...bases.map((b) => ({
      label: b.name,
      hubs: [b, ...hubs.filter((h) => h.served_by === b.code)],
    })),
    ...(orphans.length ? [{ label: "Local stops", hubs: orphans }] : []),
  ];
  const status = message && (
    <p role="status" className="rounded-lg bg-warning-soft p-3 text-warning-text">
      {message}
    </p>
  );
  return (
    <main className="h-full space-y-5 overflow-y-auto p-5 text-fg">
      <button onClick={close} className="min-h-12 font-semibold text-primary-text">
        ← Orders
      </button>
      <h1 className="text-title font-bold">Book transport</h1>
      <form
        onSubmit={(e) => void submit(e)}
        onChange={(e) => {
          const changed = e.target as unknown as HTMLInputElement;
          // Ticking the declaration or choosing a payment is not a different order.
          if (!SEARCHED.has(changed.name)) return;
          reset();
          setRoutes(null);
        }}
      >
        <fieldset disabled={busy} className="space-y-4">
          <h2 className="text-heading font-semibold">Where and when</h2>
          {(["origin", "destination"] as const).map((end) => (
            <label key={end} className="block">
              {end === "origin" ? "From" : "To"}
              <select className={input} name={end} required defaultValue="">
                <option value="">Choose a place</option>
                {places.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.hubs.map((h) => (
                      <option key={h.code} value={h.code}>
                        {h.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          ))}
          <label className="block">
            Ready date · Japan time
            <input className={input} name="ready" type="date" required defaultValue={today()} />
          </label>
          <h2 className="text-heading font-semibold">What you are sending</h2>
          <label className="block">
            Goods
            <input className={input} name="description" required maxLength={100} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              Category
              <select className={input} name="goods">
                <option value="food">Food</option>
                <option value="medicine">Medicine</option>
                <option value="essentials">Essentials</option>
                <option value="general">General</option>
              </select>
            </label>
            <label className="block">
              Temperature
              <select className={input} name="zone">
                <option value="ambient">Room temp.</option>
                <option value="controlled">10–20 °C</option>
                <option value="chilled">Chilled 2–8 °C</option>
                <option value="frozen">Frozen −18 °C</option>
              </select>
            </label>
            <label className="block">
              Size
              <select className={input} name="size">
                <option value="S">Small</option>
                <option value="M">Medium</option>
                <option value="L">Large</option>
                <option value="cage">Cage</option>
                <option value="pallet">Pallet</option>
              </select>
            </label>
            <label className="block">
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
            <label className="block">
              Total weight (kg)
              <input
                className={input}
                name="weight"
                type="number"
                inputMode="decimal"
                min="0.001"
                step="0.001"
                required
              />
            </label>
            <label className="block">
              Total volume (m³)
              <input
                className={input}
                name="volume"
                type="number"
                inputMode="decimal"
                min="0.001"
                step="0.001"
                required
              />
            </label>
          </div>
          <label className="block">
            Reservation
            <select className={input} name="reservation">
              <option value="standard">Standard</option>
              <option value="hard">Guaranteed (food, medicine, essentials)</option>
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
            {busy && !routes ? "Searching…" : "Find routes"}
          </button>
          {!selected && status}
          <div ref={found} className="space-y-3">
            {routes?.length === 0 && (
              <p className="rounded-lg bg-surface p-3">
                No truck goes there directly on that day. Try another date or a nearer hub.
              </p>
            )}
            {routes?.map((r, i) => (
              <label
                key={r.trip_id}
                className="block rounded-xl border border-border-strong bg-surface p-3 has-checked:border-primary has-checked:bg-primary-soft"
              >
                <input
                  type="radio"
                  name="route"
                  checked={i === choice}
                  onChange={() => {
                    setChoice(i);
                  }}
                />{" "}
                <span className="font-bold">¥{r.price.price_yen.toLocaleString()}</span> · arrives{" "}
                {date(r.legs.at(-1)?.arrives_at ?? "")} JST
                {r.legs.map((leg) => (
                  <span key={leg.kind + leg.departs_at} className="block text-meta text-fg-muted">
                    {date(leg.departs_at)} {leg.from_name} → {leg.to_name}
                    {leg.kind === "truck" ? "" : " (van)"}
                  </span>
                ))}
              </label>
            ))}
          </div>
          <h2 className="text-heading font-semibold">Payment</h2>
          <label className="block">
            Business name
            <input className={input} name="business" required maxLength={80} defaultValue={name} />
          </label>
          <label className="block">
            Billing address (optional)
            <input className={input} name="address" maxLength={120} />
          </label>
          <label className="block">
            Pay by
            <select className={input} name="payment">
              <option value="cash">Cash (現金)</option>
              <option value="card">Card (カード)</option>
              <option value="bank_transfer">Bank transfer (振込)</option>
            </select>
          </label>
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" required className="size-6" /> No hazardous goods or chemicals
          </label>
          {selected && status}
          {booked && show ? null : (
            <button disabled={!selected} className={button}>
              {duplicate
                ? "Confirm repeat order"
                : selected
                  ? `Book · ¥${selected.price.price_yen.toLocaleString()}`
                  : "Choose a route to book"}
            </button>
          )}
        </fieldset>
      </form>
    </main>
  );
}
