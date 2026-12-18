import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

test("Unauthenticated visitor is redirected from protected routes to /login", async ({
  page,
}) => {
  for (const path of ["/dashboard", "/markets", "/scanner", "/portfolio", "/reports"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test("Authenticated user is redirected away from public auth routes and can log out", async ({
  page,
}) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
  await page.route("**/api/market/ticker/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          symbol: "BTCUSDT",
          lastPrice: "92000",
          priceChange: "1000",
          priceChangePercent: "1.1",
          weightedAvgPrice: "91000",
          highPrice: "93000",
          lowPrice: "90000",
          volume: "1000",
          quoteVolume: "92000000",
        },
      }),
    });
  });

  await page.goto("/login");
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  const tokenAfterLogout = await page.evaluate(() =>
    localStorage.getItem("token")
  );
  expect(tokenAfterLogout).toBeNull();
});

test("401 Unauthorized response clears stale token and redirects to /login", async ({
  page,
}) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
  await page.route("**/api/watchlist", async (route) => {
    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Invalid or expired token.",
      }),
    });
  });

  await page.goto("/watchlist");
  await expect(page).toHaveURL(/\/login$/);
});
