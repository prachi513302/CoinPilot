import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

const MOCK_TICKERS: Record<string, { lastPrice: string; priceChange: string; priceChangePercent: string; quoteVolume: string }> = {
  BTCUSDT: { lastPrice: "92000", priceChange: "1800", priceChangePercent: "2.00", quoteVolume: "1500000000" },
  ETHUSDT: { lastPrice: "3200", priceChange: "-50", priceChangePercent: "-1.54", quoteVolume: "800000000" },
  BNBUSDT: { lastPrice: "640", priceChange: "12", priceChangePercent: "1.91", quoteVolume: "250000000" },
  SOLUSDT: { lastPrice: "190", priceChange: "8", priceChangePercent: "4.40", quoteVolume: "450000000" },
  XRPUSDT: { lastPrice: "2.15", priceChange: "0.05", priceChangePercent: "2.38", quoteVolume: "300000000" },
};

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
});

test("Dashboard displays portfolio overview, market cards, and live ticker table", async ({
  page,
}) => {
  await page.route("**/api/market/ticker/**", async (route) => {
    const symbol = route.request().url().split("/").pop() || "BTCUSDT";
    const data = MOCK_TICKERS[symbol] ?? MOCK_TICKERS.BTCUSDT;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          symbol,
          ...data,
          weightedAvgPrice: data.lastPrice,
          highPrice: data.lastPrice,
          lowPrice: data.lastPrice,
          volume: "10000",
          bidPrice: data.lastPrice,
          askPrice: data.lastPrice,
          count: 2500,
        },
      }),
    });
  });

  await page.goto("/dashboard");

  await expect(page.getByRole("heading", { name: "Market Overview" })).toBeVisible();
  await expect(page.getByText("Total Portfolio Value")).toBeVisible();
  await expect(page.getByText("Holdings breakdown")).toBeVisible();
  await expect(page.getByText("5 Pairs Tracked")).toBeVisible();
  await expect(page.locator("table")).toContainText("Bitcoin");
  await expect(page.locator("table")).toContainText("Ethereum");
  await expect(page.locator("table")).toContainText(/\$92,000/);

  // Search filters table rows
  await page.getByPlaceholder(/search by coin name or symbol/i).fill("Solana");
  await expect(page.locator("table tbody tr")).toHaveCount(1);
  await expect(page.locator("table tbody tr").first()).toContainText("Solana");

  // Favorite toggle updates Favorites filter
  await page.getByPlaceholder(/search by coin name or symbol/i).fill("");
  await page.getByRole("button", { name: "Add favorite" }).first().click();
  await page.getByRole("button", { name: /favorites \(1\)/i }).click();
  await expect(page.locator("table tbody tr")).toHaveCount(1);

  // Refresh button works cleanly
  await page.getByRole("button", { name: /refresh data/i }).click();
  await expect(page.getByText("Cryptocurrency Markets")).toBeVisible();
});

test("Dashboard displays error banner and retry button when market API fails", async ({
  page,
}) => {
  await page.route("**/api/market/ticker/**", async (route) => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: "Market feed temporarily unavailable",
      }),
    });
  });

  await page.goto("/dashboard");

  await expect(page.getByText(/market feed temporarily unavailable/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /try again/i })).toBeVisible();
});
