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

export async function fetchKanazawaRoute(apiUrl: string, token: string): Promise<RouteGeometry> {
  let res: Response;
  const ctl = new AbortController();
  const timer = setTimeout(() => {
    ctl.abort();
  }, DEFAULT_TIMEOUT_MS);
  try {
    res = await fetch(`${apiUrl}/api/maps/routes/kanazawa-demo`, {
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
