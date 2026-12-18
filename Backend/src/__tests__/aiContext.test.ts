
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { Candle } from "../services/binanceService.js";
import type { HistoricalData } from "../services/historicalDataService.js";

import {
  buildAIContext,
  convertAIContextToInr,
} from "../services/aiContextService.js";

const createCandle = (
  openTime: number,
  close: number,
): Candle => ({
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
});

const createHistoricalData = (): HistoricalData => ({
  symbol: "BTCUSDT",
  interval: "1m",
  source: "binance-rest",
  generatedAt: new Date(1000000).toISOString(),
  candleCount: 20,
  dataQuality: {
    originalCount: 20,
    duplicatesRemoved: 0,
    isChronological: true,
    isValid: true,
  },
  candles: Array.from(
    { length: 20 },
    (_, index) =>
      createCandle(index * 60000, 100 + index),
  ),
});

describe("AI Context Service", () => {
  it("should generate a valid AI context payload", () => {
    const historicalData = createHistoricalData();

    const result = buildAIContext(
      historicalData,
      2000000,
    );

    assert.equal(result.symbol, "BTCUSDT");
    assert.equal(result.timeframe, "1m");
    assert.equal(result.source, "binance-rest");
    assert.equal(result.candleCount, 20);
    assert.equal(result.metrics.latestClose, 119);
  });

  it("should calculate technical indicators", () => {
    const result = buildAIContext(
      createHistoricalData(),
      2000000,
    );

    assert.notEqual(result.indicators.sma, null);
    assert.notEqual(result.indicators.ema, null);
    assert.notEqual(result.indicators.rsi, null);
  });

  it("should exclude incomplete candles", () => {
    const historicalData = createHistoricalData();

    historicalData.candles.push(
      createCandle(1200000, 150),
    );

    historicalData.candleCount = 21;

    const result = buildAIContext(
      historicalData,
      1200000,
    );

    assert.equal(result.candleCount, 20);
    assert.ok(
      result.contextWarnings.includes(
        "Unclosed candles detected (current market candle may still be forming)",
      ),
    );
  });

  it("should report insufficient indicator data", () => {
    const historicalData = createHistoricalData();

    historicalData.candles = [
      createCandle(0, 100),
      createCandle(60000, 110),
    ];

    historicalData.candleCount = 2;

    const result = buildAIContext(
      historicalData,
      2000000,
    );

    assert.equal(result.indicators.sma, null);
    assert.equal(result.indicators.ema, null);
    assert.equal(result.indicators.rsi, null);
    assert.ok(result.contextWarnings.length > 0);
  });

  it("should include safe AI instructions", () => {
    const result = buildAIContext(
      createHistoricalData(),
      2000000,
    );

    assert.ok(
      result.instructions.some((instruction) =>
        instruction.includes("Do not predict"),
      ),
    );

    assert.ok(
      result.instructions.some((instruction) =>
        instruction.includes("personalized trading"),
      ),
    );
  });

  it("should reject invalid indicator periods", () => {
    assert.throws(
      () =>
        buildAIContext(
          createHistoricalData(),
          2000000,
          0,
        ),
      /Indicator period must be a positive integer/,
    );
  });

  it("should reject empty historical data", () => {
    const historicalData = createHistoricalData();
    historicalData.candles = [];
    historicalData.candleCount = 0;

    assert.throws(
      () => buildAIContext(historicalData, 2000000),
      /Historical candles are required/,
    );
  });

  it("should convert price metrics and moving averages to INR while preserving volume, percentageChange, and RSI", () => {
    const baseContext = buildAIContext(
      createHistoricalData(),
      2000000,
    );
    const updatedAt = new Date("2026-12-15T05:00:00.000Z");

    const inrContext = convertAIContextToInr(baseContext, 85, updatedAt);

    assert.equal(inrContext.currency, "INR");
    assert.equal(inrContext.usdtInrRate, 85);
    assert.equal(inrContext.conversionRateUpdatedAt, updatedAt.toISOString());
    assert.equal(
      inrContext.metrics.firstClose,
      Number((baseContext.metrics.firstClose! * 85).toFixed(6)),
    );
    assert.equal(
      inrContext.metrics.latestClose,
      Number((baseContext.metrics.latestClose! * 85).toFixed(6)),
    );
    assert.equal(
      inrContext.metrics.highestPrice,
      Number((baseContext.metrics.highestPrice! * 85).toFixed(6)),
    );
    assert.equal(
      inrContext.metrics.lowestPrice,
      Number((baseContext.metrics.lowestPrice! * 85).toFixed(6)),
    );
    assert.equal(inrContext.metrics.totalVolume, baseContext.metrics.totalVolume);
    assert.equal(
      inrContext.metrics.percentageChange,
      baseContext.metrics.percentageChange,
    );
    assert.equal(
      inrContext.indicators.sma,
      Number((baseContext.indicators.sma! * 85).toFixed(6)),
    );
    assert.equal(
      inrContext.indicators.ema,
      Number((baseContext.indicators.ema! * 85).toFixed(6)),
    );
    assert.equal(inrContext.indicators.rsi, baseContext.indicators.rsi);
  });

  it("should reject non-positive USDT to INR conversion rates", () => {
    const baseContext = buildAIContext(createHistoricalData(), 2000000);

    assert.throws(
      () => convertAIContextToInr(baseContext, 0),
      /positive number/i,
    );
  });
});
