import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../app.js";
import {
  clearMarketCache,
  setCachedCandles,
  updateMarketPrice,
  type CachedCandle,
} from "../services/marketDataService.js";
import { clearScannerCrossoverHistory } from "../services/scannerService.js";

function makeCandles(closes: number[]): CachedCandle[] {
  const start = 1_700_000_000_000;
  return closes.map((close, idx) => ({
    openTime: start + idx * 3_600_000,
    open: close,
    high: close * 1.01,
    low: close * 0.99,
    close,
    volume: 500,
    closeTime: start + (idx + 1) * 3_600_000 - 1,
    quoteAssetVolume: close * 500,
    numberOfTrades: 5,
    takerBuyBaseVolume: 250,
    takerBuyQuoteVolume: close * 250,
    isClosed: true,
  }));
}

function setupSeedData(): string {
  process.env.JWT_SECRET = "coinpilot-integration-secret";
  const token = jwt.sign(
    {
      userId: "507f1f77bcf86cd799439011",
      role: "user",
      fullName: "QA Trader",
      email: "qa@coinpilot.io",
    },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );

  clearMarketCache();
  clearScannerCrossoverHistory();

  updateMarketPrice({
    symbol: "BTCUSDT",
    price: "92000",
    priceChange: "4000",
    priceChangePercent: "4.5455",
    weightedAvgPrice: "90000",
    lastPrice: "92000",
    openPrice: "88000",
    highPrice: "93000",
    lowPrice: "87500",
    volume: "15000",
    quoteVolume: "1380000000",
  });

  updateMarketPrice({
    symbol: "ETHUSDT",
    price: "3200",
    priceChange: "-100",
    priceChangePercent: "-3.0303",
    weightedAvgPrice: "3250",
    lastPrice: "3200",
    openPrice: "3300",
    highPrice: "3320",
    lowPrice: "3180",
    volume: "90000",
    quoteVolume: "288000000",
  });

  setCachedCandles(
    "BTCUSDT",
    "1h",
    makeCandles([...new Array(22).fill(100), 98, 110])
  );
  setCachedCandles("ETHUSDT", "1h", makeCandles([3300, 3250, 3200]));

  return token;
}

test("Scanner API enforces authentication", async () => {
  const app = createApp();
  const unauth = await request(app).get("/api/scanner");
  assert.equal(unauth.status, 401);
});

test("Scanner API returns config and explainable filtered results", async () => {
  const app = createApp();
  const token = setupSeedData();

  const cfg = await request(app)
    .get("/api/scanner/config")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(cfg.status, 200);
  assert.equal(cfg.body.data.volumeUnit, "USDT_QUOTE");

  const res = await request(app)
    .get(
      "/api/scanner?minChangePercent=4&direction=bullish&minVolume=1000000000&crossover=bullish&onlyMatched=true&symbols=BTCUSDT,ETHUSDT"
    )
    .set("Authorization", `Bearer ${token}`);

  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.totalEvaluated, 2);
  assert.equal(res.body.data.totalMatched, 1);
  assert.equal(res.body.data.results.length, 1);
  assert.equal(res.body.data.results[0].symbol, "BTCUSDT");
  assert.deepEqual(res.body.data.results[0].matchedRules, [
    "percentage_move",
    "volume_threshold",
    "ema_crossover",
  ]);

  clearMarketCache();
});

test("Scanner API validates invalid query and body inputs with 400", async () => {
  const app = createApp();
  const token = setupSeedData();

  const negChange = await request(app)
    .get("/api/scanner?minChangePercent=-5")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(negChange.status, 400);

  const badDir = await request(app)
    .get("/api/scanner?direction=sideways")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badDir.status, 400);

  const badBody = await request(app)
    .post("/api/scanner/evaluate")
    .set("Authorization", `Bearer ${token}`)
    .send({ crossover: "invalid" });
  assert.equal(badBody.status, 400);

  const badInterval = await request(app)
    .get("/api/scanner?interval=2m")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(badInterval.status, 400);

  clearMarketCache();
});
