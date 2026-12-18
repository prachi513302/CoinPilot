export interface CandleLike {
  close: number;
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
        typeof price !== "number" || !Number.isFinite(price) || price <= 0
    )
  ) {
    throw new Error("Invalid closing prices.");
  }
};

// SMA = average of the last `period` closing prices.
export const calculateSMA = (
  prices: number[],
  period = 14
): number | null => {
  validatePrices(prices);
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("SMA period must be a positive integer.");
  }
  if (prices.length < period) return null;

  const recent = prices.slice(-period);
  const total = recent.reduce((sum, p) => sum + p, 0);
  return total / period;
};

// EMA: multiplier k = 2/(period+1)
// First EMA = SMA of first `period` prices.
// Next EMA = (close - prevEMA) * k + prevEMA
export const calculateEMA = (
  prices: number[],
  period = 14
): number | null => {
  validatePrices(prices);
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("EMA period must be a positive integer.");
  }
  if (prices.length < period) return null;

  let ema = prices.slice(0, period).reduce((s, p) => s + p, 0) / period;
  const k = 2 / (period + 1);
  for (let i = period; i < prices.length; i++) {
    ema = (prices[i] - ema) * k + ema;
  }
  return ema;
};

// RSI (Wilder's smoothing, default period 14)
// Returns 0-100, or null when insufficient data.
export const calculateRSI = (
  prices: number[],
  period = 14
): number | null => {
  validatePrices(prices);
  if (!Number.isInteger(period) || period <= 0) {
    throw new Error("RSI period must be a positive integer.");
  }
  if (prices.length <= period) return null; // need period+1 prices

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const change = prices[i] - prices[i - 1];
    if (change > 0) gainSum += change;
    else lossSum += Math.abs(change);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  for (let i = period + 1; i < prices.length; i++) {
    const change = prices[i] - prices[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  if (avgGain === 0) return 0;

  const rs = avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);
  return Math.min(100, Math.max(0, rsi));
};

export const calculateIndicatorsFromCandles = (
  candles: CandleLike[],
  period = 14
): IndicatorResult => {
  const closes = candles.map((c) => c.close);
  return {
    sma: calculateSMA(closes, period),
    ema: calculateEMA(closes, period),
    rsi: calculateRSI(closes, period),
  };
};
