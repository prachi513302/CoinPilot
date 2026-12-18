import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAIContext,
  buildComparisonContext,
} from "../services/aiContextService.js";
import { buildComparisonPrompt } from "../services/aiPromptService.js";
import { prepareComparisonRequest } from "../services/aiOrchestrationService.js";
import type { Candle } from "../services/binanceService.js";
import type { HistoricalData } from "../services/historicalDataService.js";

function createCandle(openTime: number, close: number): Candle {
  return {
    openTime,
    open: close - 1,
    high: close + 4,
    low: close - 4,
    close,
    volume: 250,
    closeTime: openTime + 59999,
    quoteAssetVolume: 25000,
    numberOfTrades: 40,
    takerBuyBaseVolume: 100,
    takerBuyQuoteVolume: 10000,
  };
}

function createHistoricalData(
  symbol: string,
  interval = "1h",
  count = 20,
  baseClose = 100,
): HistoricalData {
  const candles = Array.from({ length: count }, (_, idx) =>
    createCandle(idx * 60000, baseClose + idx * 2),
  );

  return {
    symbol,
    interval,
    source: "binance-rest",
    generatedAt: new Date(3000000).toISOString(),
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

test("Coin Comparison AI Services", async (t) => {
  await t.test("prepares comparison context and prompt for two different coins", () => {
    const result = prepareComparisonRequest(
      createHistoricalData("BTCUSDT", "1h", 20, 60000),
      createHistoricalData("ETHUSDT", "1h", 20, 3000),
      3000000,
      14,
    );

    assert.equal(result.status, "ready");
    assert.equal(result.task, "coin-comparison");
    assert.equal(result.context.timeframe, "1h");
    assert.equal(result.context.hasSufficientData, true);
    assert.equal(result.context.assets.length, 2);
    assert.ok(result.prompt.userPrompt.includes("BTCUSDT"));
    assert.ok(result.prompt.userPrompt.includes("ETHUSDT"));
    assert.ok(result.prompt.userPrompt.includes("same timeframe (1h)"));
  });

  await t.test("rejects comparing identical symbols", () => {
    const ctxA = buildAIContext(createHistoricalData("BTCUSDT", "1h"), 3000000);
    const ctxB = buildAIContext(createHistoricalData("BTCUSDT", "1h"), 3000000);

    assert.throws(
      () => buildComparisonContext(ctxA, ctxB, 14, 3000000),
      /two different cryptocurrencies/i,
    );
  });

  await t.test("rejects comparing assets on different timeframes", () => {
    const ctxA = buildAIContext(createHistoricalData("BTCUSDT", "1h"), 3000000);
    const ctxB = buildAIContext(createHistoricalData("ETHUSDT", "1d"), 3000000);

    assert.throws(
      () => buildComparisonContext(ctxA, ctxB, 14, 3000000),
      /same timeframe/i,
    );
  });

  await t.test("flags insufficient data when an asset has fewer than 2 closed candles", () => {
    const sufficient = createHistoricalData("BTCUSDT", "1h", 20, 60000);
    const insufficient = createHistoricalData("ETHUSDT", "1h", 1, 3000);

    const prepared = prepareComparisonRequest(sufficient, insufficient, 3000000, 14);
    assert.equal(prepared.context.hasSufficientData, false);
    assert.ok(
      prepared.context.insufficientReasons.some((r) => r.includes("ETHUSDT")),
    );
  });

  await t.test("builds prompt only with valid two-asset comparison context", () => {
    assert.throws(
      () => buildComparisonPrompt(null as never),
      /valid two-asset comparison context/i,
    );
  });
});
