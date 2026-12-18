import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

const BTC_RESULT = {
  symbol: "BTCUSDT",
  name: "Bitcoin",
  matched: true,
  currentPrice: 92000,
  previousPrice: 87000,
  priceChangePercent: 5.75,
  volume: 1450000000,
  volumeUnit: "USDT_QUOTE",
  direction: "bullish",
  indicators: {
    interval: "1h",
    ema9: 91200,
    ema21: 90500,
    prevEma9: 90400,
    prevEma21: 90450,
    sma20: 90200,
    rsi14: 62.4,
    candleCount: 100,
    candleTime: 1797220800000,
  },
  signals: [
    {
      rule: "percentage_move",
      matched: true,
      status: "ok",
      actualValue: 5.75,
      threshold: 5,
      direction: "bullish",
      explanation: "Price moved +5.75% (bullish), meeting bullish >= 5% threshold.",
    },
    {
      rule: "volume_threshold",
      matched: true,
      status: "ok",
      actualValue: 1450000000,
      threshold: 0,
      unit: "USDT_QUOTE",
      explanation: "24h USDT quote volume meets threshold.",
    },
    {
      rule: "ema_crossover",
      matched: true,
      status: "ok",
      actualValue: "bullish",
      threshold: "any",
      direction: "bullish",
      explanation: "Bullish EMA 9/21 crossover confirmed.",
    },
  ],
  matchedRules: ["percentage_move", "volume_threshold", "ema_crossover"],
  evaluatedAt: "2026-12-16T10:00:00.000Z",
  dataUpdatedAt: "2026-12-16T10:00:00.000Z",
};

const ETH_RESULT = {
  ...BTC_RESULT,
  symbol: "ETHUSDT",
  name: "Ethereum",
  matched: false,
  currentPrice: 3150,
  previousPrice: 3250,
  priceChangePercent: -3.08,
  volume: 550000000,
  direction: "bearish",
  matchedRules: [],
};

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);

  await page.route("**/api/scanner**", async (route) => {
    const url = new URL(route.request().url());
    const onlyMatched = url.searchParams.get("onlyMatched") === "true";
    const direction = url.searchParams.get("direction") || "all";
    const minChange = Number(url.searchParams.get("minChangePercent") || "0");

    const allResults = [BTC_RESULT, ETH_RESULT];
    const filtered = onlyMatched
      ? allResults.filter((item) => {
          const absOk = Math.abs(item.priceChangePercent) >= minChange;
          const dirOk = direction === "all" || item.direction === direction;
          return absOk && dirOk;
        })
      : allResults;

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          results: filtered,
          totalEvaluated: allResults.length,
          totalMatched: filtered.length,
          filters: {
            minChangePercent: minChange,
            direction,
            minVolume: 0,
            crossover: "any",
            interval: url.searchParams.get("interval") || "1h",
            onlyMatched,
            limit: 50,
          },
          volumeUnit: "USDT_QUOTE",
          feedStatus: {
            connected: true,
            stale: false,
            reconnectAttempts: 0,
            lastMessageAt: "2026-12-16T10:00:00.000Z",
            lastError: null,
          },
          evaluatedAt: "2026-12-16T10:00:00.000Z",
        },
      }),
    });
  });
});

test("Scanner loads results, filters, resets, inspects signals, and links to details", async ({
  page,
}) => {
  await page.goto("/scanner");

  await expect(
    page.getByRole("heading", { name: "Rule-Based Crypto Scanner" })
  ).toBeVisible();
  await expect(page.getByText("Showing 2 of 2 symbols")).toBeVisible();

  await page.getByLabel("Minimum percentage movement").fill("5");
  await page.getByLabel("Direction filter").selectOption("bullish");
  await expect(page.getByLabel("Only matched results")).toBeChecked();
  await page.getByRole("button", { name: "Apply filters" }).click();

  await expect(page.getByText("Showing 1 of 2 symbols")).toBeVisible();
  await expect(page.locator(".cp-table tbody tr")).toHaveCount(1);
  await expect(page.locator(".cp-table tbody tr").first()).toContainText("BTCUSDT");

  await page.getByRole("button", { name: "Reset filters" }).click();
  await expect(page.getByLabel("Only matched results")).not.toBeChecked();
  await expect(page.getByText("Showing 2 of 2 symbols")).toBeVisible();

  await page
    .locator(".cp-table tbody tr")
    .first()
    .getByRole("button", { name: "Inspect" })
    .click();
  await expect(page.locator(".cp-scanner-detail-row")).toBeVisible();
  await expect(page.locator(".cp-scanner-detail-row")).toContainText("RSI 14:");
  await page
    .locator(".cp-table tbody tr")
    .first()
    .getByRole("button", { name: "Hide" })
    .click();
  await expect(page.locator(".cp-scanner-detail-row")).toHaveCount(0);

  await page
    .locator(".cp-table tbody tr")
    .first()
    .getByRole("link", { name: "Details" })
    .click();
  await expect(page).toHaveURL(/\/markets\/BTCUSDT$/);
});
