import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

function makeCandles(count = 30) {
  const start = 1_700_000_000_000;
  return Array.from({ length: count }, (_, idx) => {
    const base = 90000 + idx * 100;
    return {
      openTime: start + idx * 3_600_000,
      open: base,
      high: base + 250,
      low: base - 150,
      close: base + 120,
      volume: 1200,
      closeTime: start + (idx + 1) * 3_600_000 - 1,
      quoteAssetVolume: base * 1200,
      numberOfTrades: 50,
      takerBuyBaseVolume: 600,
      takerBuyQuoteVolume: base * 600,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);

  await page.route("**/api/market/ticker/**", async (route) => {
    const symbol = route.request().url().split("/").pop() || "BTCUSDT";
    const isEth = symbol === "ETHUSDT";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          symbol,
          lastPrice: isEth ? "3200.50" : "92150.00",
          priceChange: isEth ? "-45.00" : "1800.00",
          priceChangePercent: isEth ? "-1.39" : "1.99",
          weightedAvgPrice: isEth ? "3210.00" : "91500.00",
          highPrice: isEth ? "3300.00" : "93000.00",
          lowPrice: isEth ? "3150.00" : "90000.00",
          volume: "12000",
          quoteVolume: isEth ? "450000000" : "1200000000",
        },
      }),
    });
  });

  await page.route("**/api/market/klines/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: makeCandles(30) }),
    });
  });

  await page.route("**/api/market/price/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { symbol: "BTCUSDT", price: "92150.00" },
      }),
    });
  });

  await page.route("**/api/alerts", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [] }),
    });
  });

  await page.goto("/markets");
});

test("Markets page displays pairs, formatted 24h changes, and filters", async ({
  page,
}) => {
  const table = page.locator(".cp-table");
  await expect(table).toBeVisible();

  const btcRow = table.locator("tbody tr").filter({ hasText: "BTCUSDT" });
  await expect(btcRow).toContainText("Bitcoin");
  await expect(btcRow.locator("td").nth(1)).toContainText("$92,150.00");
  await expect(btcRow.locator("td").nth(2)).toContainText("+1.99%");
  await expect(btcRow.locator("td").nth(2)).toHaveClass(/cp-trend up/);

  const ethRow = table.locator("tbody tr").filter({ hasText: "ETHUSDT" });
  await expect(ethRow.locator("td").nth(2)).toContainText("-1.39%");
  await expect(ethRow.locator("td").nth(2)).toHaveClass(/cp-trend down/);

  const searchInput = page.getByRole("searchbox", { name: "Filter markets" });
  await searchInput.fill("Bitcoin");
  await expect(table.locator("tbody tr")).toHaveCount(1);

  await searchInput.fill("UNKNOWNCOIN");
  await expect(page.getByText("No matching pairs")).toBeVisible();
  await expect(table).not.toBeVisible();
});

test("Selecting a coin opens CoinDetailPage with candlestick chart and indicators", async ({
  page,
}) => {
  const btcRow = page.locator(".cp-table tbody tr").filter({ hasText: "BTCUSDT" });
  await btcRow.getByRole("link", { name: "Details" }).click();

  await expect(page).toHaveURL(/\/markets\/BTCUSDT$/);
  await expect(page.getByRole("heading", { name: "BTCUSDT" })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /historical candlestick price chart/i })
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Technical Indicators" })
  ).toBeVisible();
});
