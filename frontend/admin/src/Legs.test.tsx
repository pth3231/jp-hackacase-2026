import { render, screen, fireEvent } from "@testing-library/react";
import { it, expect, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";

it("shows how far a truck runs empty on a leg", async () => {
  const leg = {
    id: "l",
    truck_route: "T1",
    departs_at: "2026-12-14T03:00:00Z",
    from_hub: "H-OME",
    to_hub: "H-OKU",
    available: true,
    fill_rate: 0,
    empty_km: 16.3,
    capacity: [],
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        Response.json(
          url.includes("trucks")
            ? [{ code: "T-001", status: "active", kind: "truck", legs: [leg], orders: [] }]
            : { items: [], total: 0 },
        ),
      ),
    ),
  );
  render(
    <MemoryRouter initialEntries={["/orders"]}>
      <App session={{ role: "ops_viewer", token: "test" }} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Trucks" }));
  expect(await screen.findByText("Empty run 16.3 km")).toBeVisible();
  vi.unstubAllGlobals();
});
