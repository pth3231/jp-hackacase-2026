import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { RouteList } from "./RouteList";

const server = setupServer(
  http.get("http://api.test/legs", () =>
    HttpResponse.json([
      { id: "l1", route: "Kanazawa → Wajima", direction: "outbound", remaining_pallets: 4 },
      { id: "l2", route: "Wajima → Kanazawa", direction: "return", remaining_pallets: 9 },
    ]),
  ),
);
beforeAll(() => {
  server.listen();
});
afterEach(() => {
  server.resetHandlers();
});
afterAll(() => {
  server.close();
});

test("lists available legs in both directions from the API", async () => {
  render(<RouteList apiBase="http://api.test" />);
  expect(await screen.findByText("Kanazawa → Wajima")).toBeInTheDocument();
  expect(screen.getByText("Wajima → Kanazawa")).toBeInTheDocument();
  expect(screen.getByText(/return/i)).toBeInTheDocument();
});
