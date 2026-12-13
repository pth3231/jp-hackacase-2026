import { render, screen, fireEvent } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";

afterEach(() => {
  vi.unstubAllGlobals();
});

const session = { role: "ops_viewer" as const, token: "test" };
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App session={session} />
    </MemoryRouter>,
  );

it("lists rejected scans with the reason", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        Response.json([
          {
            id: "1",
            shipment_ref: "KB-1",
            driver_id: "d",
            reason: "replay",
            scanned_at: "2026-12-14T03:00:00Z",
          },
        ]),
      ),
    ),
  );
  open("/scans");
  expect(await screen.findByText(/KB-1/)).toHaveTextContent("replay");
});

it("says so when rejected scans cannot be loaded", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json({}, { status: 500 }))),
  );
  open("/scans");
  expect(await screen.findByRole("alert")).toHaveTextContent("Could not load rejected scans.");
});

it("shows the shipment timeline on an order", async () => {
  const order = {
    id: "one",
    ref: "KB-1",
    shipper: "Tokyo Farm",
    address: "Tokyo",
    description: "Apples",
    quantity: 1,
    weight_kg: 1,
    volume_m3: 1,
    vehicles: ["T-001"],
    payment_method: "cash",
    price_yen: 100,
    payment_status: "paid",
    status: "accepted",
    documents: [],
    shipment: {
      status: "picked_up",
      legs: [],
      timeline: [{ status: "picked_up", at: "2026-12-14T03:00:00Z", location: "35.6,139.8" }],
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json({ items: [order], total: 1 }))),
  );
  open("/orders");
  fireEvent.click(await screen.findByRole("button", { name: /KB-1/ }));
  expect(screen.getByRole("list", { name: "Timeline" })).toHaveTextContent(
    "picked_up · 2026/12/14 12:00",
  );
  expect(screen.getByRole("list", { name: "Timeline" })).toHaveTextContent("35.6,139.8");
});
