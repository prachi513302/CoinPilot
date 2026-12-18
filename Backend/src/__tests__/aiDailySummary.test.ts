import test from "node:test";
import assert from "node:assert/strict";

import { prepareDailySummaryRequest } from "../services/aiOrchestrationService.js";
import type { DailySummaryAssetInput } from "../services/aiContextService.js";
import type { Candle } from "../services/binanceService.js";
import type { HistoricalData } from "../services/historicalDataService.js";

function createCandle(openTime: number, close: number): Candle {
  return {
    openTime,
    open: close - 1,
    high: close + 4,
    low: close - 4,
    close,
    volume: 150,
    closeTime: openTime + 59999,
    quoteAssetVolume: 15000,
    numberOfTrades: 30,
    takerBuyBaseVolume: 60,
    takerBuyQuoteVolume: 6000,
  };
}

function createHistoricalData(
  symbol: string,
  interval = "1d",
  count = 20,
  baseClose = 100,
): HistoricalData {
  const candles = Array.from({ length: count }, (_, idx) =>
    createCandle(idx * 86400000, baseClose + idx * 3),
  );

  return {
    symbol,
    interval,
    source: "binance-rest",
    generatedAt: new Date(2000000000).toISOString(),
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

test("Daily Market Summary AI Services", async (t) => {
  await t.test("tracks partial sample coverage when one asset fails or lacks data", () => {
    const inputs: DailySummaryAssetInput[] = [
      {
        symbol: "BTCUSDT",
        status: "ok",
        historicalData: createHistoricalData("BTCUSDT", "1d", 20, 60000),
      },
      {
        symbol: "ETHUSDT",
        status: "error",
        reason: "Unable to fetch historical market data",
      },
      {
        symbol: "SOLUSDT",
        status: "ok",
        historicalData: createHistoricalData("SOLUSDT", "1d", 1, 150),
      },
    ];

    const prepared = prepareDailySummaryRequest(
      ["BTCUSDT", "ETHUSDT", "SOLUSDT"],
      inputs,
      "1d",
      2000000000,
      14,
    );

    assert.equal(prepared.context.sampleCoverage.selectedCount, 3);
    assert.equal(prepared.context.sampleCoverage.processedCount, 1);
    assert.equal(prepared.context.sampleCoverage.insufficientOrMissingCount, 2);
    assert.deepEqual(prepared.context.sampleCoverage.includedSymbols, ["BTCUSDT"]);
    assert.equal(prepared.context.sampleCoverage.excludedAssets.length, 2);
    assert.equal(prepared.context.sampleCoverage.isPartialSample, true);
    assert.ok(
      prepared.context.sampleCoverage.coverageNote.includes(
        "must not be interpreted as the entire cryptocurrency market",
      ),
    );
    assert.ok(prepared.prompt !== null);
    assert.ok(
      prepared.prompt.userPrompt.includes(
        "Never describe this selected sample as the entire cryptocurrency market",
      ),
    );
  });

  await t.test("returns null prompt when zero assets are processed", () => {
    const inputs: DailySummaryAssetInput[] = [
      {
        symbol: "BTCUSDT",
        status: "error",
        reason: "Upstream timeout",
      },
    ];

    const prepared = prepareDailySummaryRequest(
      ["BTCUSDT"],
      inputs,
      "1d",
      2000000000,
      14,
    );

    assert.equal(prepared.context.sampleCoverage.processedCount, 0);
    assert.equal(prepared.context.sampleCoverage.insufficientOrMissingCount, 1);
    assert.equal(prepared.prompt, null);
  });
});
