import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import type { components } from "../../shared/api-types";
import type { Session } from "./App";

type Order = components["schemas"]["AdminOrder"];
type Fleet = components["schemas"]["Manifest"][];
type Page = components["schemas"]["Page"];
type Account = NonNullable<Session>;
const btn =
  "rounded-lg border border-border-strong px-3 py-2 font-medium bg-surface hover:bg-primary-soft disabled:opacity-50";
const card = "rounded-xl border border-border bg-surface p-5 shadow-sm";
const when = (s: string) =>
  new Date(s).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    dateStyle: "short",
    timeStyle: "short",
  });
const methods: Record<string, string> = { cash: "現金", bank_transfer: "振込", card: "カード" };
const names: Record<string, string> = {
  invoice: "請求書",
  receipt: "領収書",
  delivery_note: "納品書",
};
async function request(session: Account, path: string, method = "GET") {
  const res = await fetch("/api/admin/" + path, {
    method,
    headers: { Authorization: "Bearer " + session.token },
  });
  if (!res.ok) throw new Error("Request failed");
  return res;
}
function Timeline({ steps = [] }: { steps?: Order["shipment"]["timeline"] }) {
  return (
    <ul aria-label="Timeline" className="text-fg-muted">
      {steps.map((t, i) => (
        <li key={i}>
          {t.status} · {when(t.at)} JST {t.location}
        </li>
      ))}
    </ul>
  );
}
function Rows({ items, open }: { items: Order[]; open: (o: Order) => void }) {
  return (
    <div className="divide-y divide-border">
      {items.length === 0 ? (
        <p className="py-6 text-fg-muted">No matching orders</p>
      ) : (
        items.map((o) => (
          <button
            key={o.id}
            className="grid w-full grid-cols-2 gap-3 py-4 text-left hover:bg-primary-soft md:grid-cols-4"
            onClick={() => {
              open(o);
            }}
          >
            <span>
              <strong className="block">{o.shipper}</strong>
              <small className="break-all text-fg-muted">{o.ref}</small>
            </span>
            <span>
              {o.description} × {o.quantity}
              <small className="block">
                {o.weight_kg} kg · {o.volume_m3} m³
              </small>
            </span>
            <span>
              {o.vehicles.join(" → ")}
              <small className="block">
                {o.status} · {o.shipment.status}
              </small>
            </span>
            <span className="text-right">
              ¥{o.price_yen.toLocaleString()}
              <small className="block">
                {methods[o.payment_method]} · {o.payment_status}
              </small>
            </span>
          </button>
        ))
      )}
    </div>
  );
}

function Details({
  order: o,
  session,
  updated,
}: {
  order: Order;
  session: Account;
  updated: (order: Order) => void;
}) {
  const [error, setError] = useState(false);
  const [preview, setPreview] = useState("");
  const iframe = useRef<HTMLIFrameElement>(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const canManage = session.role !== "ops_viewer";
  async function action(path: string, mode: "preview" | "download" | "post", filename = "") {
    setError(false);
    try {
      const res = await request(
        session,
        "orders/" + o.id + "/" + path,
        mode === "post" ? "POST" : "GET",
      );
      if (mode === "post") {
        setPreview("");
        updated((await res.json()) as Order);
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      if (mode === "preview") {
        setPreview(url);
        return;
      }
      const link = document.createElement("a");
      link.href = url;
      link.download = filename + ".pdf";
      link.click();
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 30000);
    } catch {
      setError(true);
    }
  }
  return (
    <section className={card + " space-y-5"}>
      <h2 className="text-xl font-semibold">
        {o.ref} · {o.status}
      </h2>
      <p>
        {o.shipper} · {o.address}
        <br />
        {when(o.created_at)} JST
      </p>
      <p>
        {o.description} × {o.quantity} · {o.weight_kg} kg · {o.volume_m3} m³ ·{" "}
        {o.shipment.temp_zone}
      </p>
      <h3 className="font-semibold">Shipment · {o.shipment.status}</h3>
      <p>
        {when(o.shipment.pickup_at)} → {when(o.shipment.eta)} JST · {o.vehicles.join(" → ")}
      </p>
      {o.shipment.legs.map((leg, i) => (
        <p key={i}>
          {leg.vehicle} · {leg.kind} · {leg.from_name} → {leg.to_name} · {leg.custody} <br />{" "}
          {when(leg.departs_at)} → {when(leg.arrives_at)} JST
        </p>
      ))}
      <Timeline steps={o.shipment.timeline} />
      <h3 className="border-t border-border pt-4 font-semibold">
        {methods[o.payment_method]} · ¥{o.price_yen.toLocaleString()} · {o.payment_status}
      </h3>
      {canManage && o.status === "accepted" && o.payment_status === "unpaid" && (
        <div className="flex flex-wrap gap-3">
          <button
            className={btn}
            onClick={() => {
              if (window.confirm("Have you verified payment in full? This issues the receipt."))
                void action("confirm-payment", "post");
            }}
          >
            Confirm verified payment
          </button>
          <button
            className={btn}
            onClick={() => {
              if (window.confirm("Cancel this order, void documents and release space?"))
                void action("cancel", "post");
            }}
          >
            Cancel order
          </button>
        </div>
      )}
      {o.documents.map((d) => (
        <div className="flex flex-wrap items-center gap-3" key={d.id}>
          <strong>{names[d.kind]}</strong>
          <small>
            {d.number} · {d.status}
          </small>
          {d.status === "issued" && canManage && (
            <>
              <button
                className={btn}
                onClick={() => void action("documents/" + d.id + "/pdf", "preview")}
              >
                Preview
              </button>
              <button
                className={btn}
                onClick={() =>
                  void action("documents/" + d.id + "/pdf?download=true", "download", d.number)
                }
              >
                Download PDF
              </button>
            </>
          )}
        </div>
      ))}
      {preview && (
        <>
          <button className={btn} onClick={() => iframe.current?.contentWindow?.print()}>
            Print preview
          </button>
          <iframe title="Print preview" className="h-screen w-full" ref={iframe} src={preview} />
        </>
      )}
      {error && <p role="alert">Action failed. Refresh the order and check your permissions.</p>}
    </section>
  );
}

export function Dispatch({ session }: { session: Account }) {
  const [fleet, setFleet] = useState(false);
  const [current, setCurrent] = useState<Order | null>(null);
  const [data, setData] = useState<Page | null>(null);
  const [trucks, setTrucks] = useState<Fleet>([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (fleet) {
          const values = (await (await request(session, "trucks")).json()) as Fleet;
          if (active) setTrucks(values);
        } else {
          const values = (await (
            await request(
              session,
              "orders?" +
                new URLSearchParams({ q: search, state: filter, page: String(page) }).toString(),
            )
          ).json()) as Page;
          if (active) setData(values);
        }
        if (active) setFailed(false);
      } catch {
        if (active) {
          setFailed(true);
          setData(null);
          setTrucks([]);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [session, fleet, page, search, filter, version]);
  function refresh() {
    setTrucks([]);
    setData(null);
    setCurrent(null);
    setVersion((v) => v + 1);
  }
  return (
    <main className="min-h-screen bg-canvas p-5 text-fg md:p-10">
      <div className="mx-auto max-w-6xl space-y-5">
        <Link to="/dashboard" className="text-primary-text">
          ← Dashboard
        </Link>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold">Dispatch</h1>
          <nav className="flex gap-2">
            <Link to="/scans" className={btn}>
              Rejected scans
            </Link>
            <button
              className={btn}
              aria-pressed={!fleet}
              onClick={() => {
                setFleet(false);
                refresh();
              }}
            >
              Orders
            </button>
            <button
              className={btn}
              aria-pressed={fleet}
              onClick={() => {
                setFleet(true);
                refresh();
              }}
            >
              Trucks
            </button>
          </nav>
        </header>
        {failed && <p role="alert">Could not load dispatch data. Check your session.</p>}
        {current ? (
          <>
            <button className={btn} onClick={refresh}>
              Back to list
            </button>
            <Details order={current} session={session} updated={setCurrent} />
          </>
        ) : fleet ? (
          <>
            {trucks.length === 0 && <p>No vehicles scheduled</p>}
            {trucks.map((t) => (
              <section key={t.code} className={card}>
                <h2 className="text-lg font-bold">
                  {t.code} · {t.kind} · {t.status}
                </h2>
                {t.legs.map((l) => (
                  <div className="my-3 flex flex-wrap gap-3 bg-sunken p-3" key={l.id}>
                    <span>
                      {l.truck_route} · {when(l.departs_at)} JST · {l.from_hub} → {l.to_hub}
                    </span>
                    <span>
                      {l.available ? "Available" : "Unavailable"} · {Math.round(l.fill_rate * 100)}%
                      full
                    </span>
                    {l.empty_km > 0 && <span>Empty run {l.empty_km} km</span>}
                    {l.capacity.map((c) => (
                      <span key={c.temp_zone}>
                        {c.temp_zone} · {c.kg_free} kg / {c.m3_free} m³ / {c.pallets_free} pallets
                        free
                      </span>
                    ))}
                  </div>
                ))}
                <Rows items={t.orders} open={setCurrent} />
              </section>
            ))}
          </>
        ) : (
          <section className={card}>
            <div className="flex flex-wrap gap-3">
              <input
                className={btn + " grow"}
                placeholder="Order number or shipper"
                aria-label="Search orders"
                value={search}
                onChange={(e) => {
                  setData(null);
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
              <select
                aria-label="Order status"
                className={btn}
                value={filter}
                onChange={(e) => {
                  setData(null);
                  setFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                <option>accepted</option>
                <option>cancelled</option>
                <option>completed</option>
              </select>
            </div>
            {data && (
              <>
                <Rows items={data.items} open={setCurrent} />
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <button
                    className={btn}
                    disabled={page === 1}
                    onClick={() => {
                      setData(null);
                      setPage(page - 1);
                    }}
                  >
                    Previous
                  </button>
                  <span>
                    {data.total} orders · Page {page}
                  </span>
                  <button
                    className={btn}
                    disabled={page * 20 >= data.total}
                    onClick={() => {
                      setData(null);
                      setPage(page + 1);
                    }}
                  >
                    Next
                  </button>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
