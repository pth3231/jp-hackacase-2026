import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { BottomSheet, type Snap } from "./BottomSheet";

function Harness({ start = "peek" as Snap }) {
  const [snap, setSnap] = useState<Snap>(start);
  return (
    <BottomSheet snap={snap} onSnapChange={setSnap} title="Orders" header={<p>3 active</p>}>
      <p>body</p>
    </BottomSheet>
  );
}

describe("BottomSheet", () => {
  it("handle cycles peek, half, full, then back to peek", async () => {
    render(<Harness />);
    const handle = screen.getByRole("button", { name: /resize orders/i });
    const sheet = screen.getByRole("region", { name: "Orders" });
    expect(sheet).toHaveAttribute("data-snap", "peek");
    await userEvent.click(handle);
    expect(sheet).toHaveAttribute("data-snap", "half");
    await userEvent.click(handle);
    expect(sheet).toHaveAttribute("data-snap", "full");
    await userEvent.click(handle);
    expect(sheet).toHaveAttribute("data-snap", "peek");
  });
  it("arrow keys move between snaps", async () => {
    render(<Harness start="half" />);
    const handle = screen.getByRole("button", { name: /resize orders/i });
    handle.focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("region", { name: "Orders" })).toHaveAttribute("data-snap", "full");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("region", { name: "Orders" })).toHaveAttribute("data-snap", "peek");
  });
});
