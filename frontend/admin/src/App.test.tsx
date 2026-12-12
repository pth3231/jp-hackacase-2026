import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { App } from "./App";

test("unauthenticated visitor to /dashboard is redirected to login", () => {
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App session={null} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: /sign in/i })).toBeInTheDocument();
  expect(screen.queryByText(/dashboard/i)).not.toBeInTheDocument();
});

test("authenticated ops user sees the dashboard", () => {
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <App session={{ role: "ops_viewer" }} />
    </MemoryRouter>,
  );
  expect(screen.getByRole("heading", { name: /dashboard/i })).toBeInTheDocument();
});
