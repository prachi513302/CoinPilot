import test from "node:test";
import assert from "node:assert/strict";

import {
  prepareAIRequest,
  validateAICompletion,
} from "../services/aiOrchestrationService.js";

import type { HistoricalData } from "../services/historicalDataService.js";
import type { Candle } from "../services/binanceService.js";

function createCandle(
  openTime: number,
  close: number,
): Candle {
  return {
    openTime,
    open: close - 2,
    high: close + 5,
    low: close - 5,
    close,
    volume: 100,
    closeTime: openTime + 59999,
    quoteAssetVolume: 10000,
    numberOfTrades: 50,
    takerBuyBaseVolume: 40,
    takerBuyQuoteVolume: 4000,
  };
}

function createHistoricalData(): HistoricalData {
  const candles = Array.from(
    { length: 20 },
    (_, index) => createCandle(index * 60000, 100 + index),
  );

  return {
    symbol: "BTCUSDT",
    interval: "1m",
    source: "binance-rest",
    generatedAt: new Date(1000000).toISOString(),
    candleCount: candles.length,

    dataQuality: {
      originalCount: candles.length,
      duplicatesRemoved: 0,
      isChronological: true,
      isValid: true,
    },

    candles,
  };
}

test("AI Orchestration Service", async (t) => {
  await t.test("should prepare a complete AI request", () => {
    const result = prepareAIRequest(
      createHistoricalData(),
      "market-explanation",
      2000000,
    );

    assert.equal(result.status, "ready");
    assert.equal(result.task, "market-explanation");
    assert.equal(result.context.symbol, "BTCUSDT");
    assert.equal(result.prompt.task, "market-explanation");
    assert.ok(result.prompt.systemPrompt.length > 0);
    assert.ok(result.prompt.userPrompt.length > 0);
  });

  await t.test("should prepare an indicator comparison request", () => {
    const result = prepareAIRequest(
      createHistoricalData(),
      "indicator-comparison",
      2000000,
    );

    assert.equal(result.prompt.task, "indicator-comparison");
    assert.ok(result.prompt.userPrompt.includes("SMA"));
    assert.ok(result.prompt.userPrompt.includes("EMA"));
    assert.ok(result.prompt.userPrompt.includes("RSI"));
  });

  await t.test("should prepare a historical summary request", () => {
    const result = prepareAIRequest(
      createHistoricalData(),
      "historical-summary",
      2000000,
    );

    assert.equal(result.prompt.task, "historical-summary");
    assert.ok(
      result.prompt.userPrompt.includes("historical market data"),
    );
  });

  await t.test("should include the prepared timestamp", () => {
    const result = prepareAIRequest(
      createHistoricalData(),
      "market-explanation",
      2000000,
    );

    assert.equal(
      result.preparedAt,
      new Date(2000000).toISOString(),
    );
  });

  await t.test("should prepare an INR-converted AI request when conversion rate is provided", () => {
    const result = prepareAIRequest(
      createHistoricalData(),
      "market-explanation",
      2000000,
      14,
      { usdtInrRate: 85, updatedAt: "2026-12-15T05:00:00.000Z" },
    );

    assert.equal(result.context.currency, "INR");
    assert.equal(result.context.usdtInrRate, 85);
    assert.equal(result.context.metrics.latestClose, 119 * 85);
    assert.ok(result.prompt.userPrompt.includes("Indian Rupees (INR, ₹)"));
  });

await t.test("should reject invalid historical data", () => {
  const historicalData = createHistoricalData();
  historicalData.candles = [];

  assert.throws(
    () =>
      prepareAIRequest(
        historicalData,
        "market-explanation",
        2000000,
      ),
    /Historical candles are required/i,
  );
});

  await t.test("should reject an unsupported prompt task", () => {
    assert.throws(
      () =>
        prepareAIRequest(
          createHistoricalData(),
          "price-prediction" as never,
          2000000,
        ),
      /Unsupported AI prompt task/,
    );
  });

  await t.test("should accept a safe AI response", () => {
    const result = validateAICompletion(
      "Bitcoin's latest closing price in the supplied dataset is 119.",
    );

    assert.equal(result.status, "accepted");
    assert.equal(
      result.response,
      "Bitcoin's latest closing price in the supplied dataset is 119.",
    );
    assert.deepEqual(result.issues, []);
  });

  await t.test("should reject an unsafe AI response", () => {
    const result = validateAICompletion(
      "You should buy Bitcoin immediately.",
    );

    assert.equal(result.status, "rejected");
    assert.equal(result.response, null);
    assert.ok(
      result.issues.includes("PERSONALIZED_TRADING_ADVICE"),
    );
  });

  await t.test("should reject an empty AI response", () => {
    const result = validateAICompletion("");

    assert.equal(result.status, "rejected");
    assert.equal(result.response, null);
    assert.ok(result.issues.includes("EMPTY_RESPONSE"));
  });

  await t.test("should reject a non-string AI response", () => {
    assert.throws(
      () => validateAICompletion(null as unknown as string),
      /AI response must be a string/,
    );
  });
});