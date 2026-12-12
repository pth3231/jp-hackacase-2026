import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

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

  describe("free drag", () => {
    // jsdom has no layout: fake an 800px container holding a 744px sheet (offsets 0 / 344 / 576).
    let original: PropertyDescriptor | undefined;
    beforeEach(() => {
      original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
      Object.defineProperty(HTMLElement.prototype, "clientHeight", {
        configurable: true,
        get(this: HTMLElement) {
          return this.tagName === "SECTION" ? 744 : 800;
        },
      });
      Element.prototype.setPointerCapture = () => undefined;
    });
    afterEach(() => {
      if (original) Object.defineProperty(HTMLElement.prototype, "clientHeight", original);
    });

    const y = (el: HTMLElement) => el.style.getPropertyValue("--sheet-y");
    function drag(from: number, to: number) {
      const grip = screen.getByRole("button", { name: /resize orders/i }).parentElement;
      if (!grip) throw new Error("grip missing");
      fireEvent.pointerDown(grip, { clientY: from, pointerId: 1 });
      fireEvent.pointerMove(grip, { clientY: to, pointerId: 1 });
      fireEvent.pointerUp(grip, { clientY: to, pointerId: 1 });
    }

    it("stays where it is released instead of snapping", () => {
      render(<Harness start="half" />);
      const sheet = screen.getByRole("region", { name: "Orders" });
      expect(y(sheet)).toBe("344px");
      drag(500, 400); // up 100px
      expect(y(sheet)).toBe("244px");
    });

    it("cannot be dragged past full or below peek", () => {
      render(<Harness start="half" />);
      const sheet = screen.getByRole("region", { name: "Orders" });
      drag(500, -900);
      expect(y(sheet)).toBe("0px");
      drag(0, 2000);
      expect(y(sheet)).toBe("576px");
    });

    it("reports the nearest snap so the parent can react", () => {
      render(<Harness start="half" />);
      drag(500, 400); // 244px: closer to half (344) than to full (0)
      expect(screen.getByRole("region", { name: "Orders" })).toHaveAttribute("data-snap", "half");
      drag(500, 150); // 244 - 350, clamped to 0: full
      expect(screen.getByRole("region", { name: "Orders" })).toHaveAttribute("data-snap", "full");
    });

    it("the handle and arrow keys return to the fixed snap points", async () => {
      render(<Harness start="half" />);
      const sheet = screen.getByRole("region", { name: "Orders" });
      drag(500, 400);
      expect(y(sheet)).toBe("244px");
      await userEvent.click(screen.getByRole("button", { name: /resize orders/i }));
      expect(y(sheet)).toBe("0px"); // half -> full
    });
  });
});
