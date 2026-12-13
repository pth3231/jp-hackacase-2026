import { expect, test } from "@playwright/test";

const LINE = "http://localhost:4274";
const PASSWORD = "correct horse battery";

// Real browser, real LINE production build, real API and PostgreSQL (see playwright.config.ts).
test("a visitor must sign up first; the session survives a reload and ends on sign-out", async ({
  page,
}) => {
  const email = `e2e-${Date.now().toString()}@example.com`;

  await page.goto(LINE);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Orders" })).toHaveCount(0);

  await page.getByLabel("Name").fill("Aiko");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();

  // The token is an HttpOnly cookie: no script can read it.
  expect(await page.evaluate(() => document.cookie)).toBe("");
  expect(await page.evaluate(() => sessionStorage.length + localStorage.length)).toBe(0);

  await page.reload();
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
});

test("a returning user signs in with the account they created", async ({ page, request }) => {
  const email = `e2e-in-${Date.now().toString()}@example.com`;
  const made = await request.post(`${LINE}/api/auth/signup`, {
    data: { email, password: PASSWORD, display_name: "Ren" },
  });
  expect(made.status()).toBe(201);

  await page.goto(LINE);
  await page.getByRole("button", { name: "I already have an account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("wrong password!!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("Incorrect email or password");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("region", { name: "Orders" })).toBeVisible();
});
