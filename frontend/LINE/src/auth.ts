import type { components } from "../../shared/api-types";

export type User = components["schemas"]["UserOut"];
type TokenOut = components["schemas"]["TokenOut"];
export type Credentials = { email: string; password: string };

// The session is an HttpOnly cookie set by the server: scripts (and XSS) never see the token.

export class AuthError extends Error {}

async function call(path: string, init: RequestInit): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new AuthError("Could not reach the server.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (res.ok) return body;
  const detail = typeof body === "object" && body !== null && "detail" in body ? body.detail : null;
  throw new AuthError(typeof detail === "string" ? detail : "Check the form and try again.");
}

async function authenticate(path: string, payload: object): Promise<User> {
  const out = (await call(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })) as TokenOut; // server contract: generated from openapi.json, checked by `make contract`
  return out.user;
}

export const signUp = (p: Credentials & { display_name: string }) =>
  authenticate("/api/auth/signup", p);
export const signIn = (p: Credentials) => authenticate("/api/auth/signin", p);

/** The signed-in user for the session cookie, or null when there is none or it expired. */
export async function restore(): Promise<User | null> {
  try {
    return (await call("/api/auth/me", {})) as User;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  await call("/api/auth/signout", { method: "POST" }).catch(() => null);
}
