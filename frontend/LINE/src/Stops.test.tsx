import { render, screen } from "@testing-library/react";
import { it, expect, vi } from "vitest";

import { Booking } from "./Booking";

it("offers every stop as a start and an end point, by name", async () => {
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
          path.endsWith("hubs")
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

  const from = await screen.findByRole("combobox", { name: "From" });
  await screen.findAllByRole("option", { name: "古里" });
  const to = screen.getByRole("combobox", { name: "To" });
  for (const end of [from, to]) {
    for (const name of ["古里", "日原", "豊洲"]) expect(end).toHaveTextContent(name);
  }
  expect(screen.getAllByRole("option", { name: "古里" })[0]).toHaveValue("S-KORI");
  vi.unstubAllGlobals();
});
