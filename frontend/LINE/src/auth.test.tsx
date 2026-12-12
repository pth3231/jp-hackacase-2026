import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "./App";

const user = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "aiko@example.com",
  display_name: "Aiko",
  role: "shipper",
  is_active: true,
  created_at: "2026-12-13T00:00:00Z",
  last_login_at: null,
};
const tokenOut = { access_token: "tok", token_type: "bearer", expires_in: 1800, user };

function reply(status: number, body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

const fetchMock = vi.fn<typeof fetch>();

/** Route fake backend replies by path. Unlisted paths answer 401, like a visitor without a cookie. */
function backend(routes: Record<string, () => Promise<Response>>) {
  fetchMock.mockImplementation((input) => {
    const route = typeof input === "string" ? routes[input] : undefined;
    return route ? route() : reply(401, { detail: "Not authenticated" });
  });
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function fillSignup() {
  await userEvent.type(await screen.findByLabelText("Name"), "Aiko");
  await userEvent.type(screen.getByLabelText("Email"), "aiko@example.com");
  await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
}

describe("auth gate", () => {
  it("asks a visitor to sign up first and hides the app", async () => {
    backend({});
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Orders" })).not.toBeInTheDocument();
  });

  it("signs up, then opens the app; the token never reaches script-readable storage", async () => {
    backend({ "/api/auth/signup": () => reply(201, tokenOut) });
    render(<App />);
    await fillSignup();
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("region", { name: "Orders" })).toBeInTheDocument();
    const call = fetchMock.mock.calls.find(([url]) => url === "/api/auth/signup");
    expect(JSON.parse(call?.[1]?.body as string)).toEqual({
      display_name: "Aiko",
      email: "aiko@example.com",
      password: "correct horse battery",
    });
    expect(sessionStorage.length + localStorage.length).toBe(0);
  });

  it("shows the server's reason when sign-up is refused", async () => {
    backend({ "/api/auth/signup": () => reply(422, { detail: "Use 10 to 128 characters." }) });
    render(<App />);
    await fillSignup();
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use 10 to 128 characters.");
    expect(screen.queryByRole("region", { name: "Orders" })).not.toBeInTheDocument();
  });

  it("falls back to a generic message for validation arrays and network errors", async () => {
    backend({ "/api/auth/signup": () => reply(422, { detail: [{ msg: "bad email" }] }) });
    render(<App />);
    await fillSignup();
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Check the form and try again.");
    backend({ "/api/auth/signup": () => Promise.reject(new TypeError("offline")) });
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Could not reach the server.");
    });
  });

  it("lets a returning user switch to sign in", async () => {
    backend({ "/api/auth/signin": () => reply(200, tokenOut) });
    render(<App />);
    await userEvent.click(await screen.findByRole("button", { name: "I already have an account" }));
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Email"), "aiko@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "correct horse battery");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("region", { name: "Orders" })).toBeInTheDocument();
  });

  it("restores a live cookie session without asking again", async () => {
    backend({ "/api/auth/me": () => reply(200, user) });
    render(<App />);
    expect(await screen.findByRole("region", { name: "Orders" })).toBeInTheDocument();
    const init = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(init?.headers).has("Authorization")).toBe(false);
  });

  it("signs out from the profile tab: asks the server to clear the cookie, then sign-up", async () => {
    let signedOut = false;
    backend({
      "/api/auth/me": () => (signedOut ? reply(401, {}) : reply(200, user)),
      "/api/auth/signout": () => {
        signedOut = true;
        return Promise.resolve(new Response(null, { status: 204 }));
      },
    });
    render(<App />);
    await userEvent.click(await screen.findByRole("link", { name: "Profile" }));
    expect(screen.getByText("aiko@example.com")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    expect(signedOut).toBe(true);
  });
});
