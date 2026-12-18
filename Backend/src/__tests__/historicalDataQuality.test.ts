
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { Candle } from "../services/binanceService.js";

import {
  analyzeHistoricalDataQuality,
} from "../services/historicalDataQualityService.js";

const createCandle = (
  openTime: number,
  closeTime: number,
): Candle => ({
  openTime,
  open: 100,
  high: 110,
  low: 90,
  close: 105,
  volume: 100,
  closeTime,
  quoteAssetVolume: 10000,
  numberOfTrades: 50,
  takerBuyBaseVolume: 40,
  takerBuyQuoteVolume: 4000,
});

describe("Historical Data Quality Service", () => {
  it("should identify complete historical candles", () => {
    const candles = [
      createCandle(0, 59999),
      createCandle(60000, 119999),
    ];

    const result = analyzeHistoricalDataQuality(
      candles,
      "1m",
      180000,
    );

    assert.equal(result.totalCandles, 2);
    assert.equal(result.incompleteCandles, 0);
    assert.equal(result.isChronological, true);
  });

  it("should detect missing candle intervals", () => {
    const candles = [
      createCandle(0, 59999),
      createCandle(180000, 239999),
    ];

    const result = analyzeHistoricalDataQuality(
      candles,
      "1m",
      300000,
    );

    assert.equal(result.missingGaps.length, 1);
    assert.equal(result.totalMissingCandles, 2);
  });

  it("should detect incomplete candles", () => {
    const candles = [
      createCandle(60000, 119999),
      createCandle(120000, 179999),
    ];

    const result = analyzeHistoricalDataQuality(
      candles,
      "1m",
      150000,
    );

    assert.equal(result.incompleteCandles, 1);
  });

  it("should detect future candle timestamps", () => {
    const candles = [
      createCandle(200000, 259999),
    ];

    const result = analyzeHistoricalDataQuality(
      candles,
      "1m",
      100000,
    );

    assert.equal(result.futureCandles, 1);
    assert.equal(result.isValid, false);
  });

  it("should detect duplicate timestamps", () => {
    const candles = [
      createCandle(0, 59999),
      createCandle(0, 59999),
    ];

    const result = analyzeHistoricalDataQuality(
      candles,
      "1m",
      180000,
    );

    assert.equal(result.duplicates, 1);
    assert.equal(result.isValid, false);
  });

  it("should detect incorrect chronological order", () => {
    const candles = [
      createCandle(60000, 119999),
      createCandle(0, 59999),
    ];

    const result = analyzeHistoricalDataQuality(
      candles,
      "1m",
      180000,
    );

    assert.equal(result.isChronological, false);
    assert.equal(result.isValid, false);
  });

  it("should reject unsupported intervals", () => {
    assert.throws(
      () => analyzeHistoricalDataQuality([], "10x", 100000),
      /Unsupported historical interval/,
    );
  });
});
