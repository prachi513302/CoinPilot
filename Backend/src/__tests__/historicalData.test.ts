
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { Candle } from "../services/binanceService.js";

import {
  isValidCandle,
  prepareHistoricalCandles,
} from "../services/historicalDataService.js";

const createCandle = (
  openTime: number,
  close: number,
): Candle => ({
  openTime,
  open: close - 5,
  high: close + 5,
  low: close - 10,
  close,
  volume: 100,
  closeTime: openTime + 59999,
  quoteAssetVolume: 10000,
  numberOfTrades: 50,
  takerBuyBaseVolume: 40,
  takerBuyQuoteVolume: 4000,
});

describe("Historical Data Service", () => {
  it("should validate a correct candle", () => {
    const candle = createCandle(1000, 100);

    assert.equal(isValidCandle(candle), true);
  });

  it("should reject an invalid candle", () => {
    const candle = {
      ...createCandle(1000, 100),
      high: 90,
    };

    assert.equal(isValidCandle(candle), false);
  });

  it("should sort candles chronologically", () => {
    const candles = [
      createCandle(3000, 120),
      createCandle(1000, 100),
      createCandle(2000, 110),
    ];

    const result = prepareHistoricalCandles(candles);

    assert.deepEqual(
      result.candles.map((candle) => candle.openTime),
      [1000, 2000, 3000],
    );
  });

  it("should remove duplicate candles", () => {
    const candles = [
      createCandle(1000, 100),
      createCandle(2000, 110),
      createCandle(1000, 105),
    ];

    const result = prepareHistoricalCandles(candles);

    assert.equal(result.candles.length, 2);
    assert.equal(result.duplicatesRemoved, 1);
    assert.equal(result.originalCount, 3);
  });

  it("should reject empty historical data", () => {
    assert.throws(
      () => prepareHistoricalCandles([]),
      /No historical candle data available/,
    );
  });

  it("should reject invalid candle data", () => {
    const candles = [
      {
        ...createCandle(1000, 100),
        volume: -10,
      },
    ];

    assert.throws(
      () => prepareHistoricalCandles(candles),
      /Invalid historical candle detected/,
    );
  });
});
