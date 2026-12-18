
import type { MarketPrice } from "./marketDataService.js";
import type {
  AnalyticsMetrics,
  AnalyticsPayload,
} from "../types/analyticsPayload.js";

const toMetric = (
  value: string | number | undefined
): number | null => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
};

export const buildAnalyticsPayload = (
  marketPrice: MarketPrice,
  timeframe: string
): AnalyticsPayload => {
  const metrics: AnalyticsMetrics = {
    price: toMetric(marketPrice.lastPrice || marketPrice.price),
    priceChange: toMetric(marketPrice.priceChange),
    priceChangePercent: toMetric(marketPrice.priceChangePercent),
    highPrice: toMetric(marketPrice.highPrice),
    lowPrice: toMetric(marketPrice.lowPrice),
    volume: toMetric(marketPrice.volume),
    quoteVolume: toMetric(marketPrice.quoteVolume),
    weightedAvgPrice: toMetric(marketPrice.weightedAvgPrice),
    tradeCount: toMetric(marketPrice.tradeCount),
    bidPrice: toMetric(marketPrice.bidPrice),
    askPrice: toMetric(marketPrice.askPrice),
  };

  const missingData = Object.entries(metrics)
    .filter(([, value]) => value === null)
    .map(([key]) => key);

  return {
    symbol: marketPrice.symbol.toUpperCase(),
    timeframe,
    metrics,
    dataTimestamp: marketPrice.updatedAt.toISOString(),
    missingData,
    source: "binance-websocket",
  };
};

export const isValidAnalyticsPayload = (
  payload: unknown
): payload is AnalyticsPayload => {
  if (typeof payload !== "object" || payload === null) {
    return false;
  }

  const data = payload as Record<string, unknown>;

  if (
    typeof data.symbol !== "string" ||
    data.symbol.length === 0 ||
    typeof data.timeframe !== "string" ||
    data.timeframe.length === 0 ||
    typeof data.dataTimestamp !== "string" ||
    !Number.isFinite(Date.parse(data.dataTimestamp)) ||
    data.source !== "binance-websocket" ||
    !Array.isArray(data.missingData) ||
    !data.missingData.every((item) => typeof item === "string")
  ) {
    return false;
  }

  if (
    typeof data.metrics !== "object" ||
    data.metrics === null ||
    Array.isArray(data.metrics)
  ) {
    return false;
  }

  const metrics = data.metrics as Record<string, unknown>;

  const requiredMetrics = [
    "price",
    "priceChange",
    "priceChangePercent",
    "highPrice",
    "lowPrice",
    "volume",
    "quoteVolume",
    "weightedAvgPrice",
    "tradeCount",
    "bidPrice",
    "askPrice",
  ];

  return requiredMetrics.every((key) => {
    const value = metrics[key];

    return (
      value === null ||
      (typeof value === "number" && Number.isFinite(value))
    );
  });
};
