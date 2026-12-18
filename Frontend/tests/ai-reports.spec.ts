import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

function makeContext(symbol: string, timeframe = "1h") {
  return {
    symbol,
    timeframe,
    generatedAt: "2026-12-16T08:00:00.000Z",
    source: "binance-rest",
    metrics: {
      firstClose: symbol === "BTCUSDT" ? 90000 : 3000,
      latestClose: symbol === "BTCUSDT" ? 92000 : 3150,
      highestPrice: symbol === "BTCUSDT" ? 93000 : 3250,
      lowestPrice: symbol === "BTCUSDT" ? 89000 : 2950,
      totalVolume: 50000,
      percentageChange: symbol === "BTCUSDT" ? 2.22 : 5.0,
    },
    indicators: { sma: 91000, ema: 91200, rsi: 58.4 },
    dataQuality: { isValid: true, warnings: [] },
    candleCount: 99,
    recentCandles: [],
    contextWarnings: [],
    instructions: [],
  };
}

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
});

test("AI Explanation, Comparison, Daily Summary, and Saved Reports flows work end-to-end", async ({
  page,
}) => {
  const savedReport = {
    _id: "rep-e2e-1",
    userId: "e2e-user-1",
    reportType: "coin-explanation",
    symbols: ["BTCUSDT"],
    timeframe: "1h",
    indicatorPeriod: 14,
    marketDataSnapshot: { source: "binance-rest", candleCount: 99 },
    metricsAndIndicators: [
      {
        symbol: "BTCUSDT",
        candleCount: 99,
        metrics: makeContext("BTCUSDT").metrics,
        indicators: makeContext("BTCUSDT").indicators,
      },
    ],
    aiResponse: "BTCUSDT closed at $92,000 (+2.22%) on the 1h timeframe.",
    provider: "groq",
    modelName: "openai/gpt-oss-20b",
    generatedAt: "2026-12-16T08:00:00.000Z",
    warnings: [],
    createdAt: "2026-12-16T08:01:00.000Z",
    updatedAt: "2026-12-16T08:01:00.000Z",
  };

  await page.route("**/api/ai/generate", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          status: "accepted",
          symbol: "BTCUSDT",
          interval: "1h",
          task: "market-explanation",
          provider: "groq",
          model: "openai/gpt-oss-20b",
          response: savedReport.aiResponse,
          context: makeContext("BTCUSDT"),
          generatedAt: savedReport.generatedAt,
          warnings: [],
        },
      }),
    });
  });

  await page.route("**/api/ai/compare", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          status: "accepted",
          timeframe: "4h",
          indicatorPeriod: 14,
          provider: "groq",
          model: "openai/gpt-oss-20b",
          response: "BTCUSDT (+2.22%) vs ETHUSDT (+5.00%).",
          context: {
            timeframe: "4h",
            indicatorPeriod: 14,
            generatedAt: "2026-12-16T08:00:00.000Z",
            source: "binance-rest",
            assets: [makeContext("BTCUSDT", "4h"), makeContext("ETHUSDT", "4h")],
            hasSufficientData: true,
            insufficientReasons: [],
            contextWarnings: [],
            instructions: [],
          },
          generatedAt: "2026-12-16T08:00:00.000Z",
          warnings: [],
        },
      }),
    });
  });

  await page.route("**/api/ai/daily-summary", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          status: "accepted",
          timeframe: "1d",
          reportingPeriod: "Last 100 completed 1-day candles",
          indicatorPeriod: 14,
          provider: "groq",
          model: "openai/gpt-oss-20b",
          response: "Daily market summary for selected cryptocurrencies.",
          context: {
            timeframe: "1d",
            reportingPeriod: "Last 100 completed 1-day candles",
            indicatorPeriod: 14,
            generatedAt: "2026-12-16T08:00:00.000Z",
            source: "binance-rest",
            assets: [makeContext("BTCUSDT", "1d")],
            sampleCoverage: {
              selectedCount: 1,
              processedCount: 1,
              insufficientOrMissingCount: 0,
              selectedSymbols: ["BTCUSDT"],
              includedSymbols: ["BTCUSDT"],
              excludedAssets: [],
              isPartialSample: false,
              coverageNote: "Summarized 1 of 1 selected asset.",
            },
            contextWarnings: [],
            instructions: [],
          },
          generatedAt: "2026-12-16T08:00:00.000Z",
          warnings: [],
        },
      }),
    });
  });

  await page.route("**/api/reports**", async (route) => {
    const req = route.request();
    const method = req.method();
    if (method === "POST") {
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: savedReport }),
      });
      return;
    }

    if (req.url().endsWith("/rep-e2e-1")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: savedReport }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [savedReport] }),
    });
  });

  // Coin Explanation + Save Report
  await page.goto("/explain");
  await page.getByRole("button", { name: /generate explanation/i }).click();
  await expect(page.getByText(savedReport.aiResponse)).toBeVisible();
  await page.getByRole("button", { name: /save report/i }).click();
  await expect(
    page.getByRole("link", { name: /open saved report/i })
  ).toBeVisible();

  // Coin Comparison + Same-coin guard
  await page.goto("/compare");
  await page.getByLabel(/second cryptocurrency/i).selectOption("BTCUSDT");
  await expect(page.getByRole("button", { name: /compare coins/i })).toBeDisabled();
  await page.getByLabel(/second cryptocurrency/i).selectOption("ETHUSDT");
  await page.getByRole("button", { name: /compare coins/i }).click();
  await expect(page.getByText(/btcusdt \(\+2\.22%\) vs ethusdt/i)).toBeVisible();

  // Daily Summary
  await page.goto("/daily-summary");
  await page.getByRole("button", { name: /generate daily summary/i }).click();
  await expect(
    page.getByText(/daily market summary for selected cryptocurrencies/i)
  ).toBeVisible();

  // Saved Reports list + detail snapshot
  await page.goto("/reports");
  await page.getByRole("link", { name: /open report/i }).click();
  await expect(page).toHaveURL(/\/reports\/rep-e2e-1$/);
  await expect(page.getByText(savedReport.aiResponse)).toBeVisible();
});
