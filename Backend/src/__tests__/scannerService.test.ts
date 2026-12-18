import test from "node:test";
import assert from "node:assert/strict";
import {
  clearMarketCache,
  setCachedCandles,
  updateMarketPrice,
  type CachedCandle,
} from "../services/marketDataService.js";
import {
  clearScannerCrossoverHistory,
  evaluateEmaCrossover,
  evaluatePercentageMove,
  evaluateScanner,
  evaluateVolumeThreshold,
  getRecentCrossoverAlerts,
} from "../services/scannerService.js";

function buildCandles(
  closes: number[],
  startOpenTime = 1_700_000_000_000
): CachedCandle[] {
  return closes.map((close, idx) => {
    const openTime = startOpenTime + idx * 3_600_000;
    return {
      openTime,
      open: close,
      high: close * 1.01,
      low: close * 0.99,
      close,
      volume: 1000,
      closeTime: openTime + 3_599_999,
      quoteAssetVolume: close * 1000,
      numberOfTrades: 10,
      takerBuyBaseVolume: 500,
      takerBuyQuoteVolume: close * 500,
      isClosed: true,
    };
  });
}

test("Rule 1: calculates positive and negative percentage moves accurately", () => {
  const bull = evaluatePercentageMove(105.2, 100, 5, "bullish");
  assert.equal(bull.matched, true);
  assert.equal(bull.actualValue, 5.2);
  assert.equal(bull.direction, "bullish");

  const bear = evaluatePercentageMove(94, 100, 5, "bearish");
  assert.equal(bear.matched, true);
  assert.equal(bear.actualValue, -6);
  assert.equal(bear.direction, "bearish");

  const wrongDir = evaluatePercentageMove(106, 100, 5, "bearish");
  assert.equal(wrongDir.matched, false);
});

test("Rule 1: handles missing prices and prevents division by zero", () => {
  const zeroPrev = evaluatePercentageMove(100, 0, 1, "all");
  assert.equal(zeroPrev.matched, false);
  assert.equal(zeroPrev.status, "insufficient_data");
  assert.equal(zeroPrev.actualValue, null);

  const missingCurr = evaluatePercentageMove(null, 100, 1, "all");
  assert.equal(missingCurr.matched, false);
  assert.equal(missingCurr.status, "insufficient_data");
});

test("Rule 2: compares USDT quote volume threshold and handles missing volume", () => {
  const pass = evaluateVolumeThreshold(1500, 1000);
  assert.equal(pass.matched, true);
  assert.equal(pass.unit, "USDT_QUOTE");
  assert.equal(pass.actualValue, 1500);

  const fail = evaluateVolumeThreshold(900, 1000);
  assert.equal(fail.matched, false);

  const missing = evaluateVolumeThreshold(undefined, 1000);
  assert.equal(missing.matched, false);
  assert.equal(missing.status, "insufficient_data");

  const negative = evaluateVolumeThreshold(-50, 100);
  assert.equal(negative.matched, false);
  assert.equal(negative.status, "insufficient_data");
});

test("Rule 3: detects bullish and bearish EMA 9/21 crossovers", () => {
  const bullCandles = buildCandles([...new Array(22).fill(100), 98, 110]);
  const bull = evaluateEmaCrossover(bullCandles, "bullish", 9, 21);
  assert.equal(bull.signal.status, "ok");
  assert.equal(bull.signal.direction, "bullish");
  assert.equal(bull.signal.matched, true);
  assert.ok(bull.signal.prevEmaFast! < bull.signal.prevEmaSlow!);
  assert.ok(bull.signal.emaFast! > bull.signal.emaSlow!);

  const bearCandles = buildCandles([...new Array(22).fill(100), 102, 90]);
  const bear = evaluateEmaCrossover(bearCandles, "bearish", 9, 21);
  assert.equal(bear.signal.status, "ok");
  assert.equal(bear.signal.direction, "bearish");
  assert.equal(bear.signal.matched, true);
  assert.ok(bear.signal.prevEmaFast! > bear.signal.prevEmaSlow!);
  assert.ok(bear.signal.emaFast! < bear.signal.emaSlow!);
});

test("Rule 3: handles insufficient candles and avoids duplicate crossover alerts per candle", async () => {
  const short = evaluateEmaCrossover(buildCandles([100, 101, 102]), "any");
  assert.equal(short.signal.status, "insufficient_data");
  assert.equal(short.signal.matched, false);

  clearMarketCache();
  clearScannerCrossoverHistory();

  updateMarketPrice({
    symbol: "BTCUSDT",
    price: "110",
    priceChange: "10",
    priceChangePercent: "10",
    weightedAvgPrice: "105",
    lastPrice: "110",
    openPrice: "100",
    highPrice: "112",
    lowPrice: "99",
    volume: "500",
    quoteVolume: "55000",
  });
  setCachedCandles(
    "BTCUSDT",
    "1h",
    buildCandles([...new Array(22).fill(100), 98, 110])
  );

  const first = await evaluateScanner(
    { symbols: ["BTCUSDT"], crossover: "bullish" },
    false
  );
  const second = await evaluateScanner(
    { symbols: ["BTCUSDT"], crossover: "bullish" },
    false
  );

  const firstEma = first.results[0].signals.find(
    (s) => s.rule === "ema_crossover"
  );
  const secondEma = second.results[0].signals.find(
    (s) => s.rule === "ema_crossover"
  );

  assert.equal(
    firstEma?.rule === "ema_crossover" ? firstEma.isNewCandleEvent : false,
    true
  );
  assert.equal(
    secondEma?.rule === "ema_crossover" ? secondEma.isNewCandleEvent : true,
    false
  );
  assert.equal(getRecentCrossoverAlerts().length, 1);

  clearMarketCache();
  clearScannerCrossoverHistory();
});

test("Scanner evaluates filters and missing market data safely", async () => {
  clearMarketCache();
  clearScannerCrossoverHistory();

  const empty = await evaluateScanner(
    { symbols: ["BTCUSDT", "ETHUSDT"] },
    false
  );
  assert.equal(empty.totalEvaluated, 2);
  assert.equal(empty.totalMatched, 0);
  assert.equal(empty.results[0].currentPrice, null);

  updateMarketPrice({
    symbol: "BTCUSDT",
    price: "106",
    priceChange: "6",
    priceChangePercent: "6",
    weightedAvgPrice: "103",
    lastPrice: "106",
    openPrice: "100",
    highPrice: "107",
    lowPrice: "99",
    volume: "100",
    quoteVolume: "5000000",
  });

  updateMarketPrice({
    symbol: "ETHUSDT",
    price: "94",
    priceChange: "-6",
    priceChangePercent: "-6",
    weightedAvgPrice: "97",
    lastPrice: "94",
    openPrice: "100",
    highPrice: "101",
    lowPrice: "93",
    volume: "200",
    quoteVolume: "400000",
  });

  const filtered = await evaluateScanner(
    {
      symbols: ["BTCUSDT", "ETHUSDT"],
      minChangePercent: 5,
      direction: "bullish",
      minVolume: 1_000_000,
      onlyMatched: true,
    },
    false
  );

  assert.equal(filtered.totalMatched, 1);
  assert.equal(filtered.results.length, 1);
  assert.equal(filtered.results[0].symbol, "BTCUSDT");

  clearMarketCache();
});
