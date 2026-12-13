import { useEffect, useState, type SyntheticEvent } from "react";
import { Link, Navigate, Route, Routes } from "react-router-dom";

import { Dispatch } from "./Dispatch";
import { Scans } from "./Scans";
import type { components } from "../../shared/api-types";

export type Role = "ops_viewer" | "ops_manager" | "super_admin";
export type Session = { role: Role; token: string } | null;
type TokenOut = components["schemas"]["TokenOut"];
type Metrics = components["schemas"]["AuthMetrics"];

const ADMIN_ROLES: readonly string[] = ["ops_viewer", "ops_manager", "super_admin"];
const isAdminRole = (r: string): r is Role => ADMIN_ROLES.includes(r);

// No self sign-up here: accounts are provisioned by a super_admin.
async function signIn(email: string, password: string): Promise<Session> {
  let res: Response;
  try {
    res = await fetch("/api/auth/signin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error("Could not reach the server.");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail =
      typeof body === "object" && body !== null && "detail" in body ? body.detail : null;
    throw new Error(typeof detail === "string" ? detail : "Check the form and try again.");
  }
  const out = body as TokenOut;
  const role = out.user.role;
  if (!isAdminRole(role)) throw new Error("This account has no admin access.");
  // The token lives in memory only (a reload signs in again): nothing script-readable on disk.
  return { role, token: out.access_token };
}

function Dashboard({ token }: { token: string }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/admin/metrics/auth", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (res) => {
        if (!res.ok) throw new Error("rejected");
        const m = (await res.json()) as Metrics;
        setText(`${m.signins_24h.ok.toString()} ok · ${m.signins_24h.failed.toString()} failed`);
      })
      .catch(() => {
        setFailed(true);
      });
  }, [token]);
  return (
    <main>
      <h1>Dashboard</h1>
      <Link className="text-primary-text underline" to="/orders">
        Orders and trucks
      </Link>
      <p>Sign-ins, last 24 h</p>
      {text !== null && <p>{text}</p>}
      {failed && <p role="alert">Could not load sign-in numbers.</p>}
    </main>
  );
}

function Login({ onSession }: { onSession: (s: NonNullable<Session>) => void }) {
  const [error, setError] = useState<string | null>(null);
  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => {
      const v = f.get(k);
      return typeof v === "string" ? v : "";
    };
    try {
      const s = await signIn(text("email"), text("password"));
      if (s) onSession(s);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }
  return (
    <main>
      <h1>Sign in</h1>
      <form onSubmit={(e) => void submit(e)}>
        <label>
          Email
          <input name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        {error !== null && <p role="alert">{error}</p>}
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}

// Server enforces authorisation; this guard is only UX (deny by default).
export function App({
  session,
  onSession,
}: {
  session: Session;
  onSession?: (s: NonNullable<Session>) => void;
}) {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          session ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <Login onSession={onSession ?? (() => undefined)} />
          )
        }
      />
      <Route
        path="/dashboard"
        element={session ? <Dashboard token={session.token} /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/orders"
        element={session ? <Dispatch session={session} /> : <Navigate to="/login" replace />}
      />
      <Route
        path="/scans"
        element={session ? <Scans session={session} /> : <Navigate to="/login" replace />}
      />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export function Root() {
  const [session, setSession] = useState<Session>(null);
  return <App session={session} onSession={setSession} />;
}
