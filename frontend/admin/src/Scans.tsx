import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { components } from "../../shared/api-types";
import type { Session } from "./App";

type Rejected = components["schemas"]["RejectedScanOut"];

export function Scans({ session }: { session: NonNullable<Session> }) {
  const [rows, setRows] = useState<Rejected[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/admin/scans/rejected", {
      headers: { Authorization: `Bearer ${session.token}` },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("rejected");
        setRows((await res.json()) as Rejected[]);
      })
      .catch(() => {
        setFailed(true);
      });
  }, [session]);
  return (
    <main className="min-h-screen bg-canvas p-5 text-fg md:p-10">
      <div className="mx-auto max-w-6xl space-y-5">
        <Link to="/orders" className="text-primary-text">
          ← Dispatch
        </Link>
        <h1 className="text-3xl font-bold">Rejected scans</h1>
        {failed && <p role="alert">Could not load rejected scans.</p>}
        {rows?.length === 0 && <p>No rejected scans</p>}
        <ul className="divide-y divide-border">
          {rows?.map((r) => (
            <li className="py-3" key={r.id}>
              {r.shipment_ref ?? "Unknown parcel"} · {r.reason} ·{" "}
              {new Date(r.scanned_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })} JST
              <small className="block text-fg-muted">Driver {r.driver_id}</small>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
