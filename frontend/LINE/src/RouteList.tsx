import { useEffect, useState } from "react";

export type Leg = {
  id: string;
  route: string;
  direction: "outbound" | "return";
  remaining_pallets: number;
};

export function RouteList({ apiBase }: { apiBase: string }) {
  const [legs, setLegs] = useState<Leg[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(`${apiBase}/legs`)
      .then((r) =>
        r.ok ? (r.json() as Promise<Leg[]>) : Promise.reject(new Error(String(r.status))),
      )
      .then(setLegs)
      .catch(() => {
        setFailed(true);
      });
  }, [apiBase]);

  if (failed) return <p role="alert">Could not load routes.</p>;
  if (!legs) return <p>Loading…</p>;
  return (
    <ul>
      {legs.map((l) => (
        <li key={l.id}>
          <span>{l.route}</span> <em>{l.direction}</em> · {l.remaining_pallets} pallets left
        </li>
      ))}
    </ul>
  );
}
