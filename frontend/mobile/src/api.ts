import type { components } from "../../shared/api-types";

type TokenOut = components["schemas"]["TokenOut"];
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
