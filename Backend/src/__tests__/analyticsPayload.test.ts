
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { MarketPrice } from "../services/marketDataService.js";

import {
  buildAnalyticsPayload,
  isValidAnalyticsPayload,
} from "../services/analyticsPayloadService.js";

const sampleMarketPrice: MarketPrice = {
  symbol: "BTCUSDT",
  price: "95000.50",
  priceChange: "1200.50",
  priceChangePercent: "1.28",
  weightedAvgPrice: "94500.25",
  lastPrice: "95000.50",
  highPrice: "96000.00",
  lowPrice: "93000.00",
  volume: "1250.75",
  quoteVolume: "118000000.50",
  tradeCount: 50000,
  bidPrice: "94999.50",
  askPrice: "95001.00",
  updatedAt: new Date("2026-12-14T10:00:00.000Z"),
};

describe("Analytics Payload Service", () => {
  it("should generate a valid analytics payload", () => {
    const payload = buildAnalyticsPayload(sampleMarketPrice, "24h");

    assert.equal(payload.symbol, "BTCUSDT");
    assert.equal(payload.metrics.price, 95000.5);
    assert.equal(payload.missingData.length, 0);
    assert.equal(isValidAnalyticsPayload(payload), true);
  });

  it("should identify missing market metrics", () => {
    const incompletePrice: MarketPrice = {
      ...sampleMarketPrice,
      bidPrice: undefined,
      askPrice: undefined,
    };

    const payload = buildAnalyticsPayload(incompletePrice, "24h");

    assert.equal(payload.metrics.bidPrice, null);
    assert.equal(payload.metrics.askPrice, null);
    assert.ok(payload.missingData.includes("bidPrice"));
    assert.ok(payload.missingData.includes("askPrice"));
  });

  it("should reject an invalid analytics payload", () => {
    const invalidPayload = {
      symbol: "BTCUSDT",
      timeframe: "24h",
      metrics: {},
      dataTimestamp: "invalid-date",
      missingData: [],
      source: "unknown",
    };

    assert.equal(isValidAnalyticsPayload(invalidPayload), false);
  });
});
