import type { components } from "../../shared/api-types";

type TokenOut = components["schemas"]["TokenOut"];
export type RouteGeometry = components["schemas"]["RouteGeometryOut"];
export type Role = "shipper" | "delivery";
export type Session = {
  name: string;
  email: string;
  token: string;
  role: string;
  carrier: string | null;
};
export type SignUpInput = {
  role: Role;
  display_name: string;
  email: string;
  password: string;
  carrier?: string;
};

export const DEFAULT_TIMEOUT_MS = 10_000;

async function post(
  apiUrl: string,
  path: string,
  payload: object,
  timeoutMs: number,
): Promise<Session> {
  let res: Response;
  // Without a deadline, an address nothing answers on leaves the button spinning forever.
  const ctl = new AbortController();
  const timer = setTimeout(() => {
    ctl.abort();
  }, timeoutMs);
  try {
    res = await fetch(`${apiUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctl.signal,
    });
  } catch {
    throw new Error(`Could not reach the server. Tried ${apiUrl}`);
  } finally {
    clearTimeout(timer);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail =
      typeof body === "object" && body !== null && "detail" in body ? body.detail : null;
    throw new Error(typeof detail === "string" ? detail : "Check the form and try again.");
  }
  const out = body as TokenOut;
  // shortcut: the token lives in memory (a restart signs in again); move it to expo-secure-store
  // (`npx expo install expo-secure-store`) once people need to stay signed in across shifts.
  return {
    name: out.user.display_name,
    email: out.user.email,
    token: out.access_token,
    role: out.user.role,
    carrier: out.user.carrier,
  };
}

export const signUp = (apiUrl: string, input: SignUpInput, timeoutMs = DEFAULT_TIMEOUT_MS) =>
  post(apiUrl, "/api/auth/signup", input, timeoutMs);
export const signIn = (
  apiUrl: string,
  email: string,
  password: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
) => post(apiUrl, "/api/auth/signin", { email, password }, timeoutMs);

function isRouteGeometry(body: unknown): body is RouteGeometry {
  if (typeof body !== "object" || body === null) return false;
  return (
    "encoded_polyline" in body &&
    typeof body.encoded_polyline === "string" &&
    body.encoded_polyline.length >= 2 &&
    "distance_meters" in body &&
    typeof body.distance_meters === "number" &&
    Number.isFinite(body.distance_meters) &&
    body.distance_meters >= 0 &&
    "duration" in body &&
    typeof body.duration === "string" &&
    body.duration.length > 0
  );
}

export async function fetchDemoRoute(apiUrl: string, token: string): Promise<RouteGeometry> {
  let res: Response;
  const ctl = new AbortController();
  const timer = setTimeout(() => {
    ctl.abort();
  }, DEFAULT_TIMEOUT_MS);
  try {
    res = await fetch(`${apiUrl}/api/maps/routes/okutama-demo`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: ctl.signal,
    });
  } catch {
    throw new Error(`Could not load the road route. Tried ${apiUrl}`);
  } finally {
    clearTimeout(timer);
  }

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail =
      typeof body === "object" && body !== null && "detail" in body ? body.detail : null;
    throw new Error(
      typeof detail === "string" ? detail : "The road route could not be loaded. Try again.",
    );
  }
  if (!isRouteGeometry(body)) throw new Error("The server returned invalid route data.");
  return body;
}

type DriverShipment = components["schemas"]["DriverShipmentOut"];
type ScanStep = components["schemas"]["ScanStep"];

/** One of the driver's shipments, in the shape the screens show. */
export type Order = {
  id: string;
  ref: string;
  from: string;
  to: string;
  status: DriverShipment["status"];
  eta: string;
  pickupAt: string;
  size: string;
  quantity: number;
  zone: string;
  nextStep: ScanStep | null;
  nextVehicle: string | null;
};

async function call(url: string, init: RequestInit): Promise<Response> {
  const ctl = new AbortController();
  const timer = setTimeout(() => {
    ctl.abort();
  }, DEFAULT_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDriverShipments(apiUrl: string, token: string): Promise<Order[]> {
  const res = await call(`${apiUrl}/api/driver/shipments`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const body: unknown = await res.json();
  if (!res.ok || !Array.isArray(body)) throw new Error("Could not load your shipments.");
  return (body as DriverShipment[]).map((s) => ({
    id: s.id,
    ref: s.ref,
    from: s.legs[0]?.from_name ?? "",
    to: s.legs[s.legs.length - 1]?.to_name ?? "",
    status: s.status,
    eta: new Date(s.eta).toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" }),
    pickupAt: new Date(s.pickup_at).toLocaleString("ja-JP", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    size: s.size,
    quantity: s.quantity,
    zone: s.temp_zone,
    nextStep: s.next_step,
    nextVehicle: s.next_vehicle,
  }));
}

export async function postScan(
  apiUrl: string,
  token: string,
  scan: components["schemas"]["ScanIn"],
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const res = await call(`${apiUrl}/api/scans`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(scan),
  });
  if (res.ok) return { ok: true };
  const body: unknown = await res.json().catch(() => null);
  const detail = typeof body === "object" && body !== null && "detail" in body ? body.detail : null;
  return { ok: false, reason: typeof detail === "string" ? detail : "rejected" };
}

async function getList<T>(apiUrl: string, token: string, path: string): Promise<T[]> {
  const res = await call(`${apiUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body: unknown = await res.json();
  if (!res.ok || !Array.isArray(body)) throw new Error("Could not load.");
  return body as T[];
}

export const fetchHubs = (apiUrl: string, token: string) =>
  getList<components["schemas"]["HubOut"]>(apiUrl, token, "/api/hubs");
export const fetchVehicles = (apiUrl: string, token: string) =>
  getList<components["schemas"]["DriverVehicleOut"]>(apiUrl, token, "/api/driver/vehicles");
/** Routes still to run; `daysBack` adds the ones that finished that recently. */
export const fetchTrips = (apiUrl: string, token: string, daysBack = 0) =>
  getList<components["schemas"]["DriverTripOut"]>(
    apiUrl,
    token,
    `/api/driver/trips${daysBack ? `?days_back=${daysBack.toString()}` : ""}`,
  );

/** The saved trip, or the reason it was refused. */
export async function declareTrip(
  apiUrl: string,
  token: string,
  trip: components["schemas"]["TripIn"],
): Promise<components["schemas"]["DriverTripOut"] | string> {
  const res = await call(`${apiUrl}/api/driver/trips`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(trip),
  });
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body as components["schemas"]["DriverTripOut"];
  const detail = typeof body === "object" && body !== null && "detail" in body ? body.detail : null;
  return typeof detail === "string" ? detail : "The route was refused. Check the stops.";
}
