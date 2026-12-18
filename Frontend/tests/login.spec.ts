import { test, expect } from "@playwright/test";
import { E2E_API_URL, TEST_TOKEN, TEST_USER, mockSocketIoIdle } from "./helpers/auth";

test("Login page renders email, password, and Google sign-in controls", async ({
  page,
}) => {
  await page.goto("/login");

  await expect(page.getByRole("heading", { name: /sign in to coinpilot/i })).toBeVisible();
  await expect(page.getByLabel(/email address/i)).toBeVisible();
  await expect(page.getByPlaceholder(/enter your password/i)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /terms of service/i })).toBeVisible();
  const forgotLink = page.getByRole("link", { name: /forgot password\?/i });
  await expect(forgotLink).toBeVisible();
  const rowBox = await page.locator(".cp-auth-row").boundingBox();
  const linkBox = await forgotLink.boundingBox();
  expect(rowBox).not.toBeNull();
  expect(linkBox).not.toBeNull();
  if (rowBox && linkBox) {
    expect(Math.abs((rowBox.x + rowBox.width) - (linkBox.x + linkBox.width))).toBeLessThan(2);
  }
  await expect(page.getByRole("button", { name: /^sign in$/i })).toBeVisible();
});

test("Login UI blocks sign in when Terms of Service checkbox is unchecked", async ({
  page,
}) => {
  let apiCalled = false;
  await page.route("**/api/auth/login", async (route) => {
    apiCalled = true;
    await route.abort();
  });

  await page.goto("/login");
  const termsCheckbox = page.getByRole("checkbox", { name: /terms of service/i });
  await expect(termsCheckbox).toBeVisible();
  await expect(termsCheckbox).not.toBeChecked();
  await expect(termsCheckbox).toHaveJSProperty("validity.valueMissing", true);

  await page.getByLabel(/email address/i).fill(TEST_USER.email);
  await page.getByPlaceholder(/enter your password/i).fill("Password123!");
  await page.getByRole("button", { name: /^sign in$/i }).click();

  await expect(page).toHaveURL(/\/login$/);
  expect(apiCalled).toBe(false);
});

test("Login UI shows server error on invalid credentials", async ({ page }) => {
  await page.route("**/api/auth/login", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Invalid email or password",
      }),
    });
  });

  await page.goto("/login");
  await page.getByLabel(/email address/i).fill("wrong@coinpilot.io");
  await page.getByPlaceholder(/enter your password/i).fill("WrongPassword123!");
  await page.getByRole("checkbox", { name: /terms of service/i }).check();
  await page.getByRole("button", { name: /^sign in$/i }).click();

  await expect(page.getByRole("alert")).toContainText("Invalid email or password");
  await expect(page).toHaveURL(/\/login$/);
});

test("Login UI stores token and redirects to dashboard on success", async ({
  page,
}) => {
  await mockSocketIoIdle(page);
  await page.route("**/api/market/ticker/**", async (route) => {
    const symbol = route.request().url().split("/").pop() || "BTCUSDT";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          symbol,
          lastPrice: "92000",
          priceChange: "1200",
          priceChangePercent: "1.32",
          weightedAvgPrice: "91000",
          highPrice: "93000",
          lowPrice: "90000",
          volume: "10000",
          quoteVolume: "920000000",
          count: 1500,
        },
      }),
    });
  });

  await page.route("**/api/auth/login", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        message: "Login successful",
        token: TEST_TOKEN,
        user: TEST_USER,
      }),
    });
  });

  await page.goto("/login");
  await page.getByLabel(/email address/i).fill(TEST_USER.email);
  await page.getByPlaceholder(/enter your password/i).fill("Password123!");
  await page.getByRole("checkbox", { name: /terms of service/i }).check();
  await page.getByRole("button", { name: /^sign in$/i }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  const storedToken = await page.evaluate(() => localStorage.getItem("token"));
  expect(storedToken).toBe(TEST_TOKEN);
});

test.describe("Live Login API (env-gated)", () => {
  const email = process.env.E2E_TEST_EMAIL;
  const password = process.env.E2E_TEST_PASSWORD;

  test.skip(!email || !password, "Set E2E_TEST_EMAIL and E2E_TEST_PASSWORD to run live API login checks");

  test("Login API accepts valid credentials and rejects invalid ones", async ({
    request,
  }) => {
    const validRes = await request.post(`${E2E_API_URL}/auth/login`, {
      data: { email, password },
    });
    expect(validRes.status()).toBe(200);
    const body = await validRes.json();
    expect(body).toHaveProperty("token");
    expect(body).toHaveProperty("user");

    const badPassRes = await request.post(`${E2E_API_URL}/auth/login`, {
      data: { email, password: "WrongPassword123!" },
    });
    expect(badPassRes.status()).toBe(401);

    const emptyRes = await request.post(`${E2E_API_URL}/auth/login`, {
      data: { email: "", password: "" },
    });
    expect(emptyRes.status()).toBe(400);
  });
});
