import { render, screen, fireEvent } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { Home } from "./App";
it("shows booking with payment options", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json([]))),
  );
  render(
    <Home
      user={{
        carrier: null,
        role: "shipper",
        display_name: "Farm",
        id: "a",
        email: "farm@example.com",
        is_active: true,
        created_at: "",
        last_login_at: null,
      }}
      onSignOut={() => undefined}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Book transport" }));
  expect(await screen.findByText(/振込/)).toBeVisible();
  vi.unstubAllGlobals();
});

it("quotes and retries a confirmed repeat order with the same key", async () => {
  const leg = {
    id: "one",
    trip_id: "trip",
    vehicle: "T1",
    vehicle_kind: "truck",
    available: true,
    from_hub: "A",
    to_hub: "B",
    departs_at: "2030-01-01T00:00:00Z",
    arrives_at: "2030-01-01T01:00:00Z",
    capacity: [{ temp_zone: "ambient" }],
  };
  const keys: string[] = [];
  const fares: (string | null)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string, opts?: RequestInit) => {
      if (path.endsWith("legs")) return Promise.resolve(Response.json([leg]));
      if (path.endsWith("price")) return Promise.resolve(Response.json({ price_yen: 800 }));
      if (!opts) return Promise.resolve(Response.json([]));
      fares.push(new Headers(opts.headers).get("If-Price-Yen"));
      keys.push(new Headers(opts.headers).get("Idempotency-Key") ?? "");
      return Promise.resolve(
        keys.length === 1
          ? Response.json({ detail: "POSSIBLE_DUPLICATE_ORDER" }, { status: 409 })
          : Response.json({
              ref: "KB-71",
              price_yen: 800,
              status: "awaiting_pickup",
              pickup_at: leg.departs_at,
            }),
      );
    }),
  );
  render(
    <Home
      user={{
        carrier: null,
        role: "shipper",
        display_name: "Farm",
        id: "a",
        email: "farm@example.com",
        is_active: true,
        created_at: "",
        last_login_at: null,
      }}
      onSignOut={() => undefined}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Book transport" }));
  await screen.findByText(/T1 · A/);
  for (const [label, value] of [
    ["Goods", "Apples"],
    ["Total weight (kg)", "3"],
    ["Total volume (m³)", "1"],
  ] as const)
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Check price and availability"));
  fireEvent.click(await screen.findByText("Confirm booking"));
  fireEvent.click(await screen.findByText("Confirm repeat order"));
  expect(await screen.findByText(/Booked KB-71/)).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(fares).toEqual(["800", "800"]);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  fireEvent.click(screen.getByText("← Orders"));
  vi.unstubAllGlobals();
});
