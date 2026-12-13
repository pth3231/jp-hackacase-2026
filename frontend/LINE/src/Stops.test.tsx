import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";

import { Booking } from "./Booking";

it("offers every stop of the van loop at both ends, by name", async () => {
  const leg = {
    id: "l",
    trip_id: "t",
    vehicle: "T-001",
    vehicle_kind: "truck",
    available: true,
    from_hub: "H-KOT",
    to_hub: "H-OKU",
    departs_at: "2030-01-01T00:00:00Z",
    arrives_at: "2030-01-01T01:00:00Z",
    capacity: [{ temp_zone: "ambient" }],
  };
  const stop = (code: string, name: string, served_by: string) => ({
    code,
    name,
    kind: "van_stop",
    served_by,
  });
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) =>
      Promise.resolve(
        Response.json(
          path.endsWith("legs")
            ? [leg]
            : path.endsWith("hubs")
              ? [
                  stop("S-KORI", "古里", "H-OKU"),
                  stop("S-NIPP", "日原", "H-OKU"),
                  stop("S-TOYO", "豊洲", "H-KOT"),
                ]
              : [],
        ),
      ),
    ),
  );
  render(<Booking name="Farm" close={() => undefined} />);

  expect(await screen.findByRole("option", { name: "古里" })).toHaveValue("S-KORI");
  expect(screen.getByRole("option", { name: "日原" })).toHaveValue("S-NIPP");
  const pickup = screen.getByRole("combobox", { name: /Van pickup/ });
  expect(pickup).toHaveTextContent("豊洲");
  expect(pickup).not.toHaveTextContent("古里");
  vi.unstubAllGlobals();
});
