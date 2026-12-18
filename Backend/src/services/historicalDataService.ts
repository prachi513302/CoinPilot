
import {
  getCryptoKlines,
  type Candle,
} from "./binanceService.js";

export interface HistoricalData {
  symbol: string;
  interval: string;
  source: "binance-rest";
  generatedAt: string;
  candleCount: number;
  dataQuality: {
    originalCount: number;
    duplicatesRemoved: number;
    isChronological: boolean;
    isValid: boolean;
  };
  candles: Candle[];
}

// Validate individual historical candle
export const isValidCandle = (candle: Candle): boolean => {
  const values = [
    candle.openTime,
    candle.open,
    candle.high,
    candle.low,
    candle.close,
    candle.volume,
    candle.closeTime,
    candle.quoteAssetVolume,
    candle.numberOfTrades,
    candle.takerBuyBaseVolume,
    candle.takerBuyQuoteVolume,
  ];

  if (values.some((value) => !Number.isFinite(value))) {
    return false;
  }

  if (
    candle.openTime < 0 ||
    candle.closeTime < candle.openTime ||
    candle.open <= 0 ||
    candle.high <= 0 ||
    candle.low <= 0 ||
    candle.close <= 0 ||
    candle.volume < 0 ||
    candle.quoteAssetVolume < 0 ||
    candle.numberOfTrades < 0 ||
    !Number.isInteger(candle.numberOfTrades) ||
    candle.takerBuyBaseVolume < 0 ||
    candle.takerBuyQuoteVolume < 0
  ) {
    return false;
  }

  // Validate OHLC price relationships
  if (
    candle.high < Math.max(candle.open, candle.close) ||
    candle.low > Math.min(candle.open, candle.close) ||
    candle.high < candle.low
  ) {
    return false;
  }

  return true;
};

// Prepare historical candles for analytics
export const prepareHistoricalCandles = (
  candles: Candle[],
): {
  candles: Candle[];
  originalCount: number;
  duplicatesRemoved: number;
} => {
  if (!Array.isArray(candles)) {
    throw new Error("Historical candles must be an array");
  }

  if (candles.length === 0) {
    throw new Error("No historical candle data available");
  }

  // Reject invalid candle records
  for (const candle of candles) {
    if (!isValidCandle(candle)) {
      throw new Error("Invalid historical candle detected");
    }
  }

  // Remove duplicate candles using openTime
  const uniqueCandles = new Map<number, Candle>();

  for (const candle of candles) {
    uniqueCandles.set(candle.openTime, candle);
  }

  // Sort candles from oldest to newest
  const preparedCandles = Array.from(uniqueCandles.values())
    .sort((a, b) => a.openTime - b.openTime);

  return {
    candles: preparedCandles,
    originalCount: candles.length,
    duplicatesRemoved: candles.length - preparedCandles.length,
  };
};

// Fetch and prepare historical market data
export const getPreparedHistoricalData = async (
  symbol: string,
  interval: string = "1d",
  limit: number = 30,
): Promise<HistoricalData> => {
  const formattedSymbol = symbol.trim().toUpperCase();

  // Fetch existing Binance historical data
  const rawCandles = await getCryptoKlines(
    formattedSymbol,
    interval,
    limit,
  );

  // Prepare and validate the dataset
  const result = prepareHistoricalCandles(rawCandles);

  return {
    symbol: formattedSymbol,
    interval,
    source: "binance-rest",
    generatedAt: new Date().toISOString(),
    candleCount: result.candles.length,
    dataQuality: {
      originalCount: result.originalCount,
      duplicatesRemoved: result.duplicatesRemoved,
      isChronological: true,
      isValid: true,
    },
    candles: result.candles,
  };
};
