import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
it("opens the truck manifest from orders", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        Response.json(
          url.includes("trucks")
            ? [{ code: "T-001", status: "active", kind: "truck", legs: [], orders: [] }]
            : { items: [], total: 0 },
        ),
      ),
    ),
  );
  render(
    <MemoryRouter initialEntries={["/orders"]}>
      <App session={{ role: "ops_manager", token: "test" }} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Trucks" }));
  expect(await screen.findByText(/T-001/)).toBeVisible();
  vi.unstubAllGlobals();
});

it("searches, opens a booking, previews a document and verifies payment", async () => {
  const o = {
    id: "one",
    ref: "KB-1",
    shipper: "Tokyo Farm",
    address: "Tokyo",
    description: "Apples",
    quantity: 4,
    weight_kg: 20,
    volume_m3: 2,
    vehicles: ["T1"],
    payment_method: "cash",
    price_yen: 1800,
    payment_status: "unpaid",
    status: "accepted",
    shipment: {
      status: "awaiting_pickup",
      legs: [{ kind: "truck", from_name: "A", to_name: "B", custody: "planned" }],
    },
    documents: [
      { id: "d", kind: "invoice", status: "issued", number: "INV-1" },
      { id: "r", kind: "receipt", status: "prepared", number: "REC-1" },
    ],
  };
  const call = vi.fn((url: string) =>
    Promise.resolve(
      url.includes("/pdf")
        ? new Response(new Blob(["document"]))
        : url.endsWith("/confirm-payment")
          ? Response.json({
              ...o,
              payment_status: "paid",
              documents: o.documents.map((d) => ({ ...d, status: "issued" })),
            })
          : Response.json({ items: [o], total: 1 }),
    ),
  );
  vi.stubGlobal("fetch", call);
  vi.spyOn(window, "confirm").mockReturnValue(true);
  const create = vi.fn(() => "blob:test");
  Object.defineProperty(URL, "createObjectURL", { value: create, configurable: true });
  Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true });
  render(
    <MemoryRouter initialEntries={["/orders"]}>
      <App session={{ role: "ops_manager", token: "test" }} />
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText("Search orders"), { target: { value: "Farm" } });
  fireEvent.change(screen.getByLabelText("Order status"), { target: { value: "accepted" } });
  fireEvent.click(await screen.findByText("Tokyo Farm"));
  expect(screen.getByText("領収書")).toBeVisible();
  expect(screen.getAllByText("Preview")).toHaveLength(1);
  fireEvent.click(screen.getByText("Preview"));
  expect(await screen.findByTitle("Print preview")).toBeVisible();
  const frame = screen.getByTitle<HTMLIFrameElement>("Print preview");
  const print = vi.fn();
  Object.defineProperty(frame.contentWindow, "print", { value: print, configurable: true });
  fireEvent.click(screen.getByRole("button", { name: "Print preview" }));
  expect(print).toHaveBeenCalledOnce();
  const saved: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push(this.download);
  });
  fireEvent.click(screen.getByRole("button", { name: "Download PDF" }));
  await waitFor(() => {
    expect(saved).toEqual(["INV-1.pdf"]);
  });
  fireEvent.click(screen.getByText("Confirm verified payment"));
  expect(await screen.findByText(/· paid/)).toBeVisible();
  expect(screen.getAllByText("Preview")).toHaveLength(2);
  expect(call.mock.calls.some(([path]) => path.endsWith("/confirm-payment"))).toBe(true);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("clears previously visible customer data when a search fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          items: [
            {
              id: "123",
              ref: "KB-123",
              shipper: "Visible Farm",
              vehicles: [],
              price_yen: 20,
              shipment: { status: "reserved" },
            },
          ],
          total: 1,
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 403 })),
  );
  render(
    <MemoryRouter initialEntries={["/orders"]}>
      <App session={{ role: "ops_viewer", token: "test" }} />
    </MemoryRouter>,
  );
  expect(await screen.findByText("Visible Farm")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Search orders"), { target: { value: "another" } });
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText("Visible Farm")).toBeNull();
  vi.unstubAllGlobals();
});
