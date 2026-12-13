import { expect, request, test } from "@playwright/test";

const LINE = "http://localhost:4274";
const API = "http://localhost:8100";
const PASSWORD = "correct horse battery"; // the accounts start-backend.sh creates

type Listed = { id: string; ref: string; next_step: string; next_vehicle: string };

test("book, scan at pickup and delivery, and see it in admin", async ({ page }) => {
  const api = await request.newContext({ baseURL: API });
  const signedIn = await api.post("/api/auth/signin", {
    data: { email: "driver@e2e.example", password: PASSWORD },
  });
  expect(signedIn.status()).toBe(200);
  const { access_token } = (await signedIn.json()) as { access_token: string };
  const driver = { Authorization: `Bearer ${access_token}` };

  // The shipper books in the browser.
  await page.goto(LINE);
  await page.getByLabel("Name").fill("E2E Farm");
  await page.getByLabel("Email").fill("shipper@e2e.example");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByRole("button", { name: "Book transport" }).click();
  await page.locator('input[name="description"]').fill("Vegetables");
  await page.locator('input[name="weight"]').fill("20");
  await page.locator('input[name="volume"]').fill("0.2");
  await page.getByRole("combobox", { name: "From" }).selectOption("H-KOT");
  await page.getByRole("combobox", { name: "To" }).selectOption("H-OKU");
  await page.getByRole("button", { name: "Find routes" }).click();
  await expect(page.getByRole("radio").first()).toBeChecked();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Check price and availability" }).click();
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/^Booked KB-/)).toBeVisible();
  await page.getByRole("button", { name: "← Orders" }).click();
  await page.getByRole("button", { name: /KB-/ }).click();
  await expect(page.getByRole("img", { name: /Parcel QR/ })).toBeVisible();

  const listed = await page.request.get(`${LINE}/api/shipments`);
  const [{ id, ref }] = (await listed.json()) as [Listed];
  const detail = await page.request.get(`${LINE}/api/shipments/${id}`);
  const { qr_token } = (await detail.json()) as { qr_token: string };

  // The driver scans what the list says is next; the shipper's screen follows.
  const scan = async (step: string, vehicle: string) =>
    api.post("/api/scans", {
      headers: driver,
      data: { token: qr_token, step, vehicle, location: { lat: 35.645, lng: 139.826 } },
    });
  const next = async () => {
    const res = await api.get("/api/driver/shipments", { headers: driver });
    const [row] = (await res.json()) as [Listed];
    return row;
  };
  const first = await next();
  expect((await scan(first.next_step, first.next_vehicle)).status()).toBe(200);
  await expect(page.getByText("Picked up", { exact: true })).toBeVisible({ timeout: 8_000 });
  const last = await next();
  expect((await scan(last.next_step, last.next_vehicle)).status()).toBe(200);
  await expect(page.getByText("Delivered", { exact: true })).toBeVisible({ timeout: 8_000 });
  expect((await scan("pickup", first.next_vehicle)).status()).toBe(409);

  // Admin sees the timeline and the rejected replay.
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@e2e.example");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Orders and trucks" }).click();
  await page.getByRole("button", { name: new RegExp(ref) }).click();
  await expect(page.getByRole("list", { name: "Timeline" })).toContainText("delivered");
  await page.getByRole("link", { name: "Rejected scans" }).click();
  await expect(page.getByRole("heading", { name: "Rejected scans" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: ref })).toContainText("replay");
});
