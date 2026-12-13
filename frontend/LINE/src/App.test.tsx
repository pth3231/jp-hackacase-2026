import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Home } from "./App";

const account = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "aiko@example.com",
  display_name: "Aiko",
  carrier: null,
  role: "shipper" as const,
  is_active: true,
  created_at: "2026-12-13T00:00:00Z",
  last_login_at: null,
};
const App = () => <Home user={account} onSignOut={() => undefined} />;

const shipment = (n: number, status: string, saving = 0) => ({
  id: `s${n.toString()}`,
  ref: `KB-${n.toString()}`,
  status,
  eta: "2026-12-14T05:20:00Z",
  pickup_at: "2026-12-14T03:00:00Z",
  price_yen: 8500,
  saving_yen: saving,
  legs: [{ from_name: "新木場", to_name: "奥多摩" }],
});
let listed: ReturnType<typeof shipment>[];
const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  listed = [shipment(1, "awaiting_pickup", 1200), shipment(2, "delivered"), shipment(3, "bumped")];
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input) => {
    const url = input as string;
    if (url === "/api/shipments") return json(listed);
    const one = listed.find((s) => url === `/api/shipments/${s.id}`);
    if (!one) return json({ detail: "Shipment not found" }, 404);
    return json({
      ...one,
      qr_token: "signed.token",
      timeline: [
        { status: "reserved", at: "2026-12-13T00:12:00Z", location: null },
        { status: "assigned", at: "2026-12-13T00:13:00Z", location: null },
      ],
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const open = async (ref: string) => {
  await userEvent.click(await screen.findByRole("button", { name: new RegExp(ref) }));
};

describe("App shell", () => {
  it("opens on Orders with the sheet and the tab bar", () => {
    render(<App />);
    expect(screen.getByRole("region", { name: "Orders" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "page");
  });

  it("lists the shipper's own shipments with price and saving", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: /KB-1 · 奥多摩/ })).toHaveTextContent(
      "¥8,500 · saved ¥1,200",
    );
    expect(screen.getByText("3 shown")).toBeInTheDocument();
  });

  it("says so when the orders cannot be loaded", async () => {
    fetchMock.mockImplementation(() => json({ detail: "boom" }, 500));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load your orders.");
  });

  it("shows the parcel QR and follows the status as the driver scans", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<App />);
    await open("KB-1");
    expect(await screen.findByTitle("Parcel QR for KB-1")).toBeInTheDocument();
    expect(screen.getByText("Awaiting pickup")).toBeInTheDocument();
    listed = [shipment(1, "picked_up")];
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(await screen.findByText("Picked up")).toBeInTheDocument();
  });

  it("a delivered shipment has no QR to scan", async () => {
    render(<App />);
    await open("KB-2");
    expect(await screen.findByRole("heading", { name: "KB-2" })).toBeInTheDocument();
    expect(screen.queryByTitle(/Parcel QR/)).not.toBeInTheDocument();
  });

  it("tracking shows when each step really happened", async () => {
    render(<App />);
    await open("KB-1");
    await screen.findByTitle("Parcel QR for KB-1");
    await userEvent.click(screen.getByRole("button", { name: "Customer tracking view" }));
    expect(screen.getByRole("list", { name: "Delivery timeline" })).toHaveTextContent(
      "Booked09:12",
    );
  });

  it("a bumped order is not shown as on the way", async () => {
    render(<App />);
    await open("KB-3");
    await userEvent.click(screen.getByRole("button", { name: "Customer tracking view" }));
    expect(screen.getByText("Bumped")).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Delivery timeline" })).not.toBeInTheDocument();
  });

  it("other tabs show a calm empty state", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("link", { name: "Earnings" }));
    expect(screen.getByText(/nothing here yet/i)).toBeInTheDocument();
  });
});
