import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateSMA,
  calculateEMA,
  calculateRSI,
  calculateIndicatorsFromPrices,
} from "../services/technicalIndicatorService.js";

// Helper: compare floating point numbers safely.
const assertClose = (
  actual: number | null,
  expected: number,
  tolerance = 1e-6,
  label = "value"
): void => {
  assert.notEqual(actual, null, `${label} should not be null`);
  const diff = Math.abs((actual as number) - expected);
  assert.ok(
    diff <= tolerance,
    `${label} expected ${expected} but got ${actual} (diff ${diff})`
  );
};

test("SMA - known sample (period 5)", () => {
  // Closing prices (10 values):
  const prices = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
  // Manual math (last 5): 15 + 16 + 17 + 18 + 19 = 85
  // SMA = 85 / 5 = 17
  const sma = calculateSMA(prices, 5);
  assertClose(sma, 17, 1e-9, "SMA(5)");
});

test("SMA - known sample (period 3)", () => {
  const prices = [1, 2, 3, 4, 5, 6];
  // Last 3: 4 + 5 + 6 = 15, SMA = 15 / 3 = 5
  assertClose(calculateSMA(prices, 3), 5, 1e-9, "SMA(3)");
});

test("SMA - insufficient data returns null", () => {
  assert.equal(calculateSMA([10, 11, 12], 5), null);
});

test("EMA - known sample (period 3) matches manual calculation", () => {
  // Prices: [10, 11, 12, 13, 14]
  // period = 3, multiplier k = 2 / (3 + 1) = 0.5
  // Initial SMA (first 3): (10 + 11 + 12) / 3 = 11
  // EMA at price 13: (13 - 11) * 0.5 + 11 = 1 + 11 = 12
  // EMA at price 14: (14 - 12) * 0.5 + 12 = 1 + 12 = 13
  const prices = [10, 11, 12, 13, 14];
  const ema = calculateEMA(prices, 3);
  assertClose(ema, 13, 1e-9, "EMA(3)");
});

test("EMA - known sample (period 5) matches manual calculation", () => {
  // Prices: [22.27, 22.19, 22.08, 22.17, 22.18, 22.13, 22.23, 22.43, 22.24, 22.29]
  // period = 5, k = 2/(5+1) = 1/3 = 0.333333...
  // Initial SMA (first 5): (22.27 + 22.19 + 22.08 + 22.17 + 22.18) / 5 = 110.89 / 5 = 22.178
  // Step 6 (22.13): (22.13 - 22.178) * 0.333333... + 22.178 = (-0.048) * 0.333333... + 22.178 = -0.016 + 22.178 = 22.162
  // Step 7 (22.23): (22.23 - 22.162) * 0.333333... + 22.162 = (0.068) * 0.333333... + 22.162 = 0.022666... + 22.162 = 22.184666...
  // Step 8 (22.43): (22.43 - 22.184666...) * 0.333333... + 22.184666... = (0.245333...) * 0.333333... + 22.184666... = 0.081777... + 22.184666... = 22.266444...
  // Step 9 (22.24): (22.24 - 22.266444...) * 0.333333... + 22.266444... = (-0.026444...) * 0.333333... + 22.266444... = -0.0088148... + 22.266444... = 22.2576296...
  // Step 10 (22.29): (22.29 - 22.2576296...) * 0.333333... + 22.2576296... = (0.0323703...) * 0.333333... + 22.2576296... = 0.0107901... + 22.2576296... = 22.2684198...
  const prices = [22.27, 22.19, 22.08, 22.17, 22.18, 22.13, 22.23, 22.43, 22.24, 22.29];
  const ema = calculateEMA(prices, 5);
  assertClose(ema, 22.26841975308642, 1e-9, "EMA(5)");
});

test("EMA - insufficient data returns null", () => {
  assert.equal(calculateEMA([10, 11], 3), null);
});

test("RSI - known sample (period 14) Wilder's method", () => {
  // Classic sample (15 closes => 14 changes, enough for RSI period 14)
  // Prices:
  const prices = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42,
    45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28,
  ];
  // Changes (1..14): -0.25, +0.06, -0.54, +0.72, +0.50, +0.27, +0.32,
  //                 +0.42, +0.24, -0.19, +0.14, -0.42, +0.67, 0.00
  // Gains:  0,    0.06, 0,    0.72, 0.50, 0.27, 0.32, 0.42, 0.24, 0,    0.14, 0,    0.67, 0
  // Losses: 0.25, 0,    0.54, 0,    0,    0,    0,    0,    0,    0.19, 0,    0.42, 0,    0
  // AvgGain = (0.06+0.72+0.50+0.27+0.32+0.42+0.24+0.14+0.67) / 14 = 3.34 / 14 = 0.23857142857142857
  // AvgLoss = (0.25+0.54+0.19+0.42) / 14 = 1.40 / 14 = 0.1
  // RS = 0.23857142857142857 / 0.1 = 2.3857142857142857
  // RSI = 100 - (100 / (1 + 2.3857142857142857)) = 100 - (100 / 3.3857142857142857) = 100 - 29.535864978902953 = 70.46413502109705
  const rsi = calculateRSI(prices, 14);
  assertClose(rsi, 70.46413502109705, 1e-9, "RSI(14)");
});

test("RSI - Wilder smoothing continues over additional prices", () => {
  // Extend the classic sample with next closes: 46.00, 46.03, 46.41
  // Previous avgGain=0.23857142857142857, avgLoss=0.1, period=14
  // Change +0? wait: previous close 46.28, next 46.00 => change = -0.28 (loss 0.28, gain 0)
  // avgGain = ((0.23857142857142857 * 13) + 0) / 14 = (3.1014285714285714) / 14 = 0.22153061224489796
  // avgLoss = ((0.1 * 13) + 0.28) / 14 = (1.3 + 0.28) / 14 = 1.58 / 14 = 0.11285714285714286
  // Next close 46.03, change = +0.03 (gain 0.03, loss 0)
  // avgGain = ((0.22153061224489796 * 13) + 0.03) / 14 = (2.8798979591836733 + 0.03) / 14 = 2.9098979591836733 / 14 = 0.20784985422740524
  // avgLoss = ((0.11285714285714286 * 13) + 0) / 14 = (1.4671428571428572) / 14 = 0.10479591836734694
  // Next close 46.41, change = +0.38 (gain 0.38, loss 0)
  // avgGain = ((0.20784985422740524 * 13) + 0.38) / 14 = (2.702048104956268 + 0.38) / 14 = 3.082048104956268 / 14 = 0.220146293211162
  // avgLoss = ((0.10479591836734694 * 13) + 0) / 14 = (1.3623469387755103) / 14 = 0.09731049562682216
  // RS = 0.220146293211162 / 0.09731049562682216 = 2.262303509761085
  // RSI = 100 - (100 / (1 + 2.2623034893)) = 100 - (100 / 3.2623034893) = 69.34685316290866
  const prices = [
    44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42,
    45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28,
    46.00, 46.03, 46.41,
  ];
  const rsi = calculateRSI(prices, 14);
  assertClose(rsi, 69.34685316290866, 1e-9, "RSI(14) smoothed");
});

test("RSI - insufficient data returns null", () => {
  // needs period+1 prices
  const prices = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]; // 14 prices
  assert.equal(calculateRSI(prices, 14), null);
});

test("RSI - all gains returns 100", () => {
  const prices = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  assertClose(calculateRSI(prices, 14), 100, 1e-9, "RSI all gains");
});

test("RSI - all losses returns 0", () => {
  const prices = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  assertClose(calculateRSI(prices, 14), 0, 1e-9, "RSI all losses");
});

test("RSI - flat prices returns 50", () => {
  const prices = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100];
  assertClose(calculateRSI(prices, 14), 50, 1e-9, "RSI flat");
});

test("Indicators reject invalid prices", () => {
  assert.throws(() => calculateSMA([10, NaN, 12], 2), /Invalid closing prices/);
  assert.throws(() => calculateEMA([10, -1, 12], 2), /Invalid closing prices/);
  assert.throws(() => calculateRSI([10, Infinity, 12], 2), /Invalid closing prices/);
  assert.throws(() => calculateSMA([], 2), /Invalid closing prices/);
});

test("Indicators reject invalid period", () => {
  const prices = [1, 2, 3, 4, 5];
  assert.throws(() => calculateSMA(prices, 0), /positive integer/);
  assert.throws(() => calculateEMA(prices, -1), /positive integer/);
  assert.throws(() => calculateRSI(prices, 1.5), /positive integer/);
});

test("calculateIndicatorsFromPrices returns all three", () => {
  const prices = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42,
    45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28];
  const result = calculateIndicatorsFromPrices(prices, 14);
  assert.ok(result.sma !== null);
  assert.ok(result.ema !== null);
  assert.ok(result.rsi !== null);
  // SMA(14) of last 14 of these 15: (44.09+44.15+43.61+44.33+44.83+45.10+45.42+45.84+46.08+45.89+46.03+45.61+46.28+46.28)/14
  // sum = 640.?? let's compute:
  // 44.09+44.15=88.24, +43.61=131.85, +44.33=176.18, +44.83=221.01, +45.10=266.11, +45.42=311.53,
  // +45.84=357.37, +46.08=403.45, +45.89=449.34, +46.03=495.37, +45.61=540.98, +46.28=587.26, +46.28=633.54
  // 633.54/14 = 45.252857142857145
  assertClose(result.sma, 45.252857142857145, 1e-9, "SMA(14)");
  assertClose(result.rsi, 70.46413502109705, 1e-9, "RSI(14)");
});
