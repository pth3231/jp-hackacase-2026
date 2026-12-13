import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { DeclaredRoutes } from "./DeclaredRoutes";

const reply = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(body) } as Response);

const trip = (id: string, from: string, to: string) => ({
  id,
  vehicle: "T-001",
  direction: "outbound",
  legs: [
    {
      from_name: from,
      to_name: to,
      departs_at: "2026-12-15T00:00:00Z",
      arrives_at: "2026-12-15T01:00:00Z",
    },
  ],
});

const hubs = [
  { code: "H-OKU", name: "奥多摩", kind: "base", served_by: null },
  { code: "H-TAC", name: "立川", kind: "base", served_by: null },
  { code: "S-KORI", name: "古里", kind: "van_stop", served_by: "H-OKU" },
];

const fetchMock = jest.fn();
let saved: unknown;

function server(post: () => Promise<Response>) {
  fetchMock.mockImplementation((url: string, init: RequestInit) => {
    if (url.endsWith("/api/driver/vehicles"))
      return reply(200, [{ code: "T-001", kind: "truck", zone: "ambient" }]);
    if (url.endsWith("/api/hubs")) return reply(200, hubs);
    if (init.method === "POST") {
      saved = JSON.parse(init.body as string);
      return post();
    }
    return reply(200, [trip("old", "青梅", "立川")]);
  });
}

beforeEach(() => {
  saved = undefined;
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

const press = (role: "button" | "radio", name: string) =>
  fireEvent.press(screen.getByRole(role, { name }));

async function fillRoute() {
  await render(<DeclaredRoutes apiUrl="http://api.test" token="tok" />);
  await press("radio", "T-001 · ambient");
  await press("button", "奥多摩");
  await press("button", "立川");
  await fireEvent.changeText(screen.getByLabelText("Date (YYYY-MM-DD)"), "2026-12-16");
  await fireEvent.changeText(screen.getByLabelText("Start time, Japan (HH:MM)"), "09:30");
}

test("saves the chosen hubs in order and lists the new route", async () => {
  server(() => reply(201, trip("new", "奥多摩", "立川")));
  await fillRoute();
  // A truck calls at bases only, so van stops are not offered for it.
  expect(screen.queryByRole("button", { name: "古里" })).toBeNull();
  expect(screen.getByText("1. 奥多摩 → 2. 立川")).toBeTruthy();

  await press("button", "Save route");

  await waitFor(() => {
    expect(screen.getByText("奥多摩 → 立川")).toBeTruthy();
  });
  expect(screen.getByText("青梅 → 立川")).toBeTruthy();
  expect(saved).toEqual({
    vehicle: "T-001",
    stops: ["H-OKU", "H-TAC"],
    departs_at: "2026-12-16T09:30:00+09:00",
    direction: "outbound",
  });
});

test("shows why the server refused, and keeps what was typed", async () => {
  server(() => reply(409, { detail: "The vehicle already has a route at that time" }));
  await fillRoute();

  await press("button", "Save route");

  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(/already has a route/);
  });
  expect(screen.getByText("1. 奥多摩 → 2. 立川")).toBeTruthy();
});

test("asks for what is missing instead of sending it", async () => {
  server(() => reply(201, {}));
  await render(<DeclaredRoutes apiUrl="http://api.test" token="tok" />);

  await press("button", "Save route");

  expect(screen.getByRole("alert")).toHaveTextContent(/vehicle, at least two stops/);
  expect(saved).toBeUndefined();
});
