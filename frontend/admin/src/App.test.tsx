import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { App, Root } from "./App";

test("unauthenticated visitor to /dashboard is redirected to login", () => {
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App session={null} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  expect(screen.queryByText(/dashboard/i)).not.toBeInTheDocument();
});

test("authenticated ops user sees the dashboard with live sign-in numbers", async () => {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(
      new Response(JSON.stringify({ signins_24h: { ok: 7, failed: 2, locked: 0 } }), {
        status: 200,
      }),
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App session={{ role: "ops_viewer", token: "tok" }} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: /dashboard/i })).toBeInTheDocument();
  expect(await screen.findByText("7 ok · 2 failed")).toBeInTheDocument();
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  expect(url).toBe("/api/admin/metrics/auth");
  expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tok");
  vi.unstubAllGlobals();
});

test("the dashboard says so when the numbers cannot be loaded", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response("{}", { status: 403 }))),
  );
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App session={{ role: "ops_viewer", token: "tok" }} />
    </MemoryRouter>,
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load sign-in numbers");
  vi.unstubAllGlobals();
});

describe("admin sign-in", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const reply = (status: number, body: unknown) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  function submit() {
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ops@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "correct horse battery" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  }

  test("an admin signs in and reaches the dashboard", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { access_token: "t", expires_in: 1800, user: { role: "ops_manager" } }),
    );
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Root />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("link", { name: /sign up/i })).not.toBeInTheDocument();
    submit();
    expect(await screen.findByRole("heading", { name: /dashboard/i })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/signin");
  });

  test("the sign-in token is kept in memory and used for the dashboard's first request", async () => {
    fetchMock.mockImplementation((input) =>
      input === "/api/auth/signin"
        ? reply(200, { access_token: "t", expires_in: 1800, user: { role: "super_admin" } })
        : reply(200, { signins_24h: { ok: 1, failed: 0, locked: 0 } }),
    );
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Root />
      </MemoryRouter>,
    );
    submit();
    expect(await screen.findByText("1 ok · 0 failed")).toBeInTheDocument();
    const init = fetchMock.mock.calls[1]?.[1];
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer t");
    expect(sessionStorage.length + localStorage.length).toBe(0);
  });

  test("a shipper account is refused and stays on the login page", async () => {
    fetchMock.mockImplementation(() =>
      reply(200, { access_token: "t", expires_in: 1800, user: { role: "shipper" } }),
    );
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Root />
      </MemoryRouter>,
    );
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("no admin access");
    expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  });

  test("wrong password shows the server message", async () => {
    fetchMock.mockImplementation(() => reply(401, { detail: "Incorrect email or password" }));
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Root />
      </MemoryRouter>,
    );
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password");
  });
});
