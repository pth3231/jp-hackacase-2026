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
  const option = {
    trip_id: "trip",
    origin_hub: "A",
    destination_hub: "B",
    first_mile: { mode: "van", stop_code: "S-A" },
    last_mile: { mode: "hub_pickup" },
    price: { price_yen: 800, benchmark_yen: 900, saving_yen: 100 },
    legs: [
      {
        kind: "first_mile",
        from_name: "豊洲",
        to_name: "新木場",
        departs_at: "2029-12-31T06:00:00Z",
        arrives_at: "2029-12-31T07:00:00Z",
      },
      {
        kind: "truck",
        from_name: "新木場",
        to_name: "奥多摩",
        departs_at: "2030-01-01T00:00:00Z",
        arrives_at: "2030-01-01T01:00:00Z",
      },
    ],
  };
  const hubs = [
    { code: "A", name: "新木場", kind: "base", served_by: null },
    { code: "B", name: "奥多摩", kind: "base", served_by: null },
  ];
  const searched: unknown[] = [];
  const sent: unknown[] = [];
  const keys: string[] = [];
  const fares: (string | null)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string, opts?: RequestInit) => {
      if (path.endsWith("hubs")) return Promise.resolve(Response.json(hubs));
      if (path.endsWith("search")) {
        searched.push(JSON.parse(opts?.body as string));
        return Promise.resolve(Response.json([option]));
      }
      if (path.endsWith("price")) return Promise.resolve(Response.json({ price_yen: 800 }));
      if (!opts) return Promise.resolve(Response.json([]));
      sent.push(JSON.parse(opts.body as string));
      fares.push(new Headers(opts.headers).get("If-Price-Yen"));
      keys.push(new Headers(opts.headers).get("Idempotency-Key") ?? "");
      return Promise.resolve(
        keys.length === 1
          ? Response.json({ detail: "POSSIBLE_DUPLICATE_ORDER" }, { status: 409 })
          : Response.json({
              id: "new-id",
              ref: "KB-71",
              price_yen: 800,
              status: "awaiting_pickup",
              pickup_at: "2030-01-01T00:00:00Z",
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
  fireEvent.click(screen.getByText("← Orders")); // the form can be left and reopened
  fireEvent.click(screen.getByRole("button", { name: "Book transport" }));
  await screen.findAllByRole("option", { name: "奥多摩" });
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "A" } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "B" } });
  fireEvent.change(screen.getByLabelText("Temperature"), { target: { value: "chilled" } });
  for (const [label, value] of [
    ["Goods", "Apples"],
    ["Total weight (kg)", "3"],
    ["Total volume (m³)", "1"],
  ] as const)
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByText("Find routes"));
  // Every leg is shown with its time, the van's included.
  expect(await screen.findByRole("radio", { name: /12\/31 15:00.*豊洲/ })).toBeChecked();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByText("Check price and availability"));
  fireEvent.click(await screen.findByText("Confirm booking"));
  fireEvent.click(await screen.findByText("Confirm repeat order"));
  expect(await screen.findByText(/Booked KB-71/)).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(fares).toEqual(["800", "800"]);
  expect(keys[0]).toBeTruthy();
  expect(keys[1]).toBe(keys[0]);
  expect(searched).toMatchObject([{ origin: "A", destination: "B", temp_zone: "chilled" }]);
  expect(sent[0]).toMatchObject({
    trip_id: "trip",
    first_mile: option.first_mile,
    temp_zone: "chilled",
  });
  // The way to the QR code is right there; it leaves the form for that shipment.
  fireEvent.click(screen.getByRole("button", { name: "Show QR code" }));
  expect(screen.queryByText("Book transport", { selector: "h1" })).toBeNull();
  vi.unstubAllGlobals();
});
