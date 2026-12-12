import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Home } from "./App";

const account = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "aiko@example.com",
  display_name: "Aiko",
  carrier: null,
  role: "shipper" as const,
  is_active: true,
  created_at: "2026-12-13T00:00:00Z",
  last_login_at: null,
};
const App = () => <Home user={account} onSignOut={() => undefined} />;

describe("App shell", () => {
  it("opens on Orders with the sheet and the tab bar", () => {
    render(<App />);
    expect(screen.getByRole("region", { name: "Orders" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "page");
  });
  it("opens an order, runs the main action, and reaches customer tracking", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /KB-2041/ }));
    expect(screen.getByRole("heading", { name: /KB-2041/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Picked up" }));
    expect(screen.getByRole("status")).toHaveTextContent("Marked as picked up");
    await userEvent.click(screen.getByRole("button", { name: "Customer tracking view" }));
    expect(screen.getByRole("region", { name: "Tracking" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Delivery timeline" })).toBeInTheDocument();
  });
  it("a delivered order cannot be moved backwards", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /KB-2043/ }));
    expect(screen.queryByRole("button", { name: "Picked up" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delivered" })).toBeDisabled();
  });
  it("shows the real status on the detail and tracking screens", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /KB-2042/ }));
    expect(screen.getByText("In transit")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Customer tracking view" }));
    expect(screen.getByText("In transit")).toBeInTheDocument();
  });
  it("a bumped order is not shown as on the way", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: /KB-2044/ }));
    await userEvent.click(screen.getByRole("button", { name: "Customer tracking view" }));
    expect(screen.getByText("Bumped")).toBeInTheDocument();
    expect(screen.queryByText("In transit")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Delivery timeline" })).not.toBeInTheDocument();
  });
  it("other tabs show a calm empty state", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("link", { name: "Earnings" }));
    expect(screen.getByText(/nothing here yet/i)).toBeInTheDocument();
  });
});
