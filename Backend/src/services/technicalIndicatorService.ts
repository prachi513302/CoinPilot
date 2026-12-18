
export interface IndicatorCandle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

export interface IndicatorResult {
  sma: number | null;
  ema: number | null;
  rsi: number | null;
}

const validatePrices = (prices: number[]): void => {
  if (
    !Array.isArray(prices) ||
    prices.length === 0 ||
    prices.some(
      (price) =>
        typeof price !== "number" ||
        !Number.isFinite(price) ||
        price <= 0
    )
  ) {
    throw new Error("Invalid closing prices.");
  }
};

// SIMPLE MOVING AVERAGE (SMA)
// SMA = (sum of the last N closing prices) / N
// Returns null when there is not enough data.
export const calculateSMA = (
  prices: number[],
  period = 14
): number | null => {
  validatePrices(prices);

  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("SMA period must be a positive integer.");
  }

  if (prices.length < period) {
    return null;
  }

  const recentPrices = prices.slice(-period);

  const total = recentPrices.reduce(
    (sum, price) => sum + price,
    0
  );

  return total / period;
};

// EXPONENTIAL MOVING AVERAGE (EMA)
// Multiplier k = 2 / (period + 1)
// First EMA is the SMA of the first `period` prices.
// Then: EMA = (currentClose - previousEMA) * k + previousEMA
// Returns null when there is not enough data.
export const calculateEMA = (
  prices: number[],
  period = 14
): number | null => {
  validatePrices(prices);

  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("EMA period must be a positive integer.");
  }

  if (prices.length < period) {
    return null;
  }

  const initialPrices = prices.slice(0, period);

  // Initialize EMA with the SMA of the first period.
  let ema =
    initialPrices.reduce((sum, price) => sum + price, 0) /
    period;

  const multiplier = 2 / (period + 1);

  for (let i = period; i < prices.length; i++) {
    const currentClose = prices[i];
    ema = (currentClose - ema) * multiplier + ema;
  }

  return ema;
};

// RELATIVE STRENGTH INDEX (RSI) - Wilder's smoothing
// 1) Compute price changes.
// 2) First average gain/loss = simple average over first `period` changes.
// 3) Smooth: avgGain = ((prevAvgGain * (period - 1)) + gain) / period
// 4) RS = avgGain / avgLoss, RSI = 100 - (100 / (1 + RS))
// Edge cases:
// - not enough data => null
// - avgLoss == 0 and avgGain == 0 => 50 (flat)
// - avgLoss == 0 => 100 (all gains)
export const calculateRSI = (
  prices: number[],
  period = 14
): number | null => {
  validatePrices(prices);

  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("RSI period must be a positive integer.");
  }

  // Need at least `period` changes => period + 1 prices.
  if (prices.length <= period) {
    return null;
  }

  let totalGain = 0;
  let totalLoss = 0;

  for (let i = 1; i <= period; i++) {
    const change = prices[i] - prices[i - 1];

    if (change > 0) {
      totalGain += change;
    } else {
      totalLoss += Math.abs(change);
    }
  }

  let averageGain = totalGain / period;
  let averageLoss = totalLoss / period;

  // Wilder's smoothing for the remaining prices.
  for (let i = period + 1; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];

    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;

    averageGain =
      (averageGain * (period - 1) + gain) / period;

    averageLoss =
      (averageLoss * (period - 1) + loss) / period;
  }

  if (averageLoss === 0) {
    return averageGain === 0 ? 50 : 100;
  }

  if (averageGain === 0) {
    return 0;
  }

  const relativeStrength = averageGain / averageLoss;
  const rsi = 100 - 100 / (1 + relativeStrength);

  // Clamp for floating point safety (should already be within 0-100).
  return Math.min(100, Math.max(0, rsi));
};

// CALCULATE ALL INDICATORS from candle objects.
export const calculateIndicators = (
  candles: IndicatorCandle[],
  period = 14
): IndicatorResult => {
  const closingPrices = candles.map(
    (candle) => candle.close
  );

  return {
    sma: calculateSMA(closingPrices, period),
    ema: calculateEMA(closingPrices, period),
    rsi: calculateRSI(closingPrices, period),
  };
};

// Convenience: calculate directly from closing prices.
export const calculateIndicatorsFromPrices = (
  closingPrices: number[],
  period = 14
): IndicatorResult => {
  return {
    sma: calculateSMA(closingPrices, period),
    ema: calculateEMA(closingPrices, period),
    rsi: calculateRSI(closingPrices, period),
  };
};

export interface EmaCrossoverPair {
  fastPeriod: number;
  slowPeriod: number;
  prevFast: number | null;
  prevSlow: number | null;
  currFast: number | null;
  currSlow: number | null;
  candleTime: number | null;
  candleCount: number;
  sufficient: boolean;
}

// EXPONENTIAL MOVING AVERAGE SERIES
// Returns an array aligned with `prices` containing null until `period` samples exist.
export const calculateEMASeries = (
  prices: number[],
  period = 14
): (number | null)[] => {
  validatePrices(prices);

  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("EMA period must be a positive integer.");
  }

  const series: (number | null)[] = new Array(prices.length).fill(null);

  if (prices.length < period) {
    return series;
  }

  let ema =
    prices.slice(0, period).reduce((sum, price) => sum + price, 0) / period;
  series[period - 1] = ema;

  const multiplier = 2 / (period + 1);

  for (let i = period; i < prices.length; i++) {
    ema = (prices[i] - ema) * multiplier + ema;
    series[i] = ema;
  }

  return series;
};

// COMPUTE PREVIOUS & CURRENT EMA VALUES FOR CROSSOVER DETECTION
export const calculateEmaCrossoverPair = (
  candles: IndicatorCandle[],
  fastPeriod = 9,
  slowPeriod = 21
): EmaCrossoverPair => {
  const closedCandles = candles.filter((c) => {
    const isValid =
      typeof c.close === "number" &&
      Number.isFinite(c.close) &&
      c.close > 0 &&
      Number.isFinite(c.openTime);
    return isValid;
  });

  const minRequired = Math.max(fastPeriod, slowPeriod) + 1;
  if (closedCandles.length < minRequired) {
    return {
      fastPeriod,
      slowPeriod,
      prevFast: null,
      prevSlow: null,
      currFast: null,
      currSlow: null,
      candleTime:
        closedCandles.length > 0
          ? closedCandles[closedCandles.length - 1].openTime
          : null,
      candleCount: closedCandles.length,
      sufficient: false,
    };
  }

  const closes = closedCandles.map((c) => c.close);
  const fastSeries = calculateEMASeries(closes, fastPeriod);
  const slowSeries = calculateEMASeries(closes, slowPeriod);

  const currIdx = closedCandles.length - 1;
  const prevIdx = closedCandles.length - 2;

  const currFast = fastSeries[currIdx];
  const currSlow = slowSeries[currIdx];
  const prevFast = fastSeries[prevIdx];
  const prevSlow = slowSeries[prevIdx];

  const sufficient =
    currFast !== null &&
    currSlow !== null &&
    prevFast !== null &&
    prevSlow !== null;

  return {
    fastPeriod,
    slowPeriod,
    prevFast,
    prevSlow,
    currFast,
    currSlow,
    candleTime: closedCandles[currIdx].openTime,
    candleCount: closedCandles.length,
    sufficient,
  };
};
