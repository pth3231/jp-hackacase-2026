import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatusPill, statusTone } from "./StatusPill";

describe("StatusPill", () => {
  it("maps shipment states to semantic tones", () => {
    expect(statusTone("delivered")).toBe("success");
    expect(statusTone("in_transit")).toBe("info");
    expect(statusTone("awaiting_pickup")).toBe("warning");
    expect(statusTone("bumped")).toBe("warning");
    expect(statusTone("failed_delivery")).toBe("danger");
    expect(statusTone("cancelled")).toBe("danger");
    expect(statusTone("draft")).toBe("neutral");
  });
  it("shows a readable label, never colour alone", () => {
    render(<StatusPill status="failed_pickup" />);
    expect(screen.getByText("Failed pickup")).toBeInTheDocument();
  });
});
