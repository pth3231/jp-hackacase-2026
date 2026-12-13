import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { DeliveryDetail } from "./screens/DeliveryDetail";
import { Tracking } from "./screens/Tracking";

const order = {
  id: "one",
  ref: "KB-9",
  from: "豊洲",
  to: "日原",
  status: "awaiting_pickup" as const,
  eta: "16:22",
  arrives: "2026-12-16T07:22:00Z",
  pickupAt: "2026-12-15T06:19:00Z",
  price: 900,
  saving: 100,
};

const detail = {
  status: "awaiting_pickup",
  qr_token: "signed.token.value",
  temp_zone: "chilled",
  size: "M",
  quantity: 2,
  timeline: [],
  legs: [
    {
      from_name: "豊洲",
      to_name: "新木場",
      departs_at: "2026-12-15T06:19:00Z",
      arrives_at: "2026-12-15T06:56:00Z",
      kind: "first_mile",
    },
  ],
};

function serve() {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json(detail))),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("prints a label with the parcel QR, the two places and the handling, but no person", async () => {
  serve();
  const print = vi.fn();
  vi.stubGlobal("print", print);
  render(<DeliveryDetail order={order} onBack={() => undefined} onTrack={() => undefined} />);

  fireEvent.click(await screen.findByRole("button", { name: "Print QR label" }));

  expect(print).toHaveBeenCalledOnce();
  const label = screen.getByTestId("print-label");
  expect(label.parentElement).toBe(document.body); // everything else is hidden on paper
  expect(within(label).getByTitle("Label QR for KB-9")).toBeInTheDocument();
  for (const text of ["KB-9", "豊洲 → 日原", "chilled", "M × 2"])
    expect(label).toHaveTextContent(text);
});

it("gives the arrival day along with the time", async () => {
  serve();
  render(<DeliveryDetail order={order} onBack={() => undefined} onTrack={() => undefined} />);

  expect(await screen.findByText(/Arrives 2026\/12\/16 16:22/)).toBeVisible();
});

it("tracks each leg with its planned time", async () => {
  serve();
  render(<Tracking order={order} onBack={() => undefined} />);

  const schedule = await screen.findByRole("list", { name: "Route schedule" });
  expect(schedule).toHaveTextContent("2026/12/15 15:19");
  expect(schedule).toHaveTextContent("豊洲 → 新木場");
});
