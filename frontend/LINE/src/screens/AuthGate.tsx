import { useState, type SyntheticEvent } from "react";

import { AuthError, signIn, signUp, type User } from "../auth";
import { Button } from "../ui/Button";

const field =
  "h-12 w-full rounded-md border border-transparent bg-sunken px-4 text-body text-fg placeholder:text-fg-muted focus:border-primary focus:bg-surface focus:outline-none";

function Field({
  label,
  ...rest
}: { label: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "className">) {
  return (
    <label className="block space-y-1">
      <span className="text-meta font-semibold text-fg">{label}</span>
      <input {...rest} className={field} />
    </label>
  );
}

export function AuthGate({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => {
      const v = f.get(k);
      return typeof v === "string" ? v : "";
    };
    const email = text("email");
    const password = text("password");
    setBusy(true);
    setError(null);
    try {
      onSignedIn(
        signup
          ? await signUp({ display_name: text("name"), email, password })
          : await signIn({ email, password }),
      );
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <main className="flex h-full flex-col justify-center gap-6 px-6">
      <header className="space-y-1">
        <h1 className="text-title font-bold text-fg">
          {signup ? "Create your account" : "Sign in"}
        </h1>
        <p className="text-body text-fg-muted">
          {signup ? "Sign up to book space on a truck." : "Welcome back."}
        </p>
      </header>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        {signup && <Field label="Name" name="name" autoComplete="name" required maxLength={100} />}
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          minLength={signup ? 10 : undefined}
        />
        {error !== null && (
          <p role="alert" className="text-meta text-danger-text">
            {error}
          </p>
        )}
        <Button type="submit" full size="lg" loading={busy}>
          {signup ? "Create account" : "Sign in"}
        </Button>
      </form>
      <Button
        variant="ghost"
        full
        onClick={() => {
          setMode(signup ? "signin" : "signup");
          setError(null);
        }}
      >
        {signup ? "I already have an account" : "Create a new account"}
      </Button>
    </main>
  );
}
