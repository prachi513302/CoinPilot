
import type { Candle } from "./binanceService.js";

import type { HistoricalData } from "./historicalDataService.js";

import {
  analyzeHistoricalDataQuality,
  type HistoricalDataQuality,
} from "./historicalDataQualityService.js";

import {
  calculateIndicatorsFromPrices,
  type IndicatorResult,
} from "./technicalIndicatorService.js";

export interface AIContextMetrics {
  firstClose: number | null;
  latestClose: number | null;
  highestPrice: number | null;
  lowestPrice: number | null;
  totalVolume: number;
  percentageChange: number | null;
}

export interface AIContextPayload {
  symbol: string;
  timeframe: string;
  generatedAt: string;
  source: "binance-rest";
  currency?: "USDT" | "INR";
  usdtInrRate?: number;
  conversionRateUpdatedAt?: string;
  metrics: AIContextMetrics;
  indicators: IndicatorResult;
  dataQuality: HistoricalDataQuality;
  candleCount: number;
  recentCandles: Candle[];
  contextWarnings: string[];
  instructions: string[];
}

const AI_INSTRUCTIONS = [
  "Explain only the market data and indicators supplied in this context.",
  "Use clear and neutral language.",
  "Mention missing or incomplete data when relevant.",
  "Do not predict future cryptocurrency prices.",
  "Do not provide personalized trading recommendations.",
  "Do not invent market metrics or technical indicator values.",
  "Explain when an indicator is unavailable because of insufficient data.",
];

export interface AIComparisonContext {
  timeframe: string;
  indicatorPeriod: number;
  generatedAt: string;
  source: "binance-rest";
  assets: [AIContextPayload, AIContextPayload];
  hasSufficientData: boolean;
  insufficientReasons: string[];
  contextWarnings: string[];
  instructions: string[];
}

export const buildComparisonContext = (
  assetA: AIContextPayload,
  assetB: AIContextPayload,
  indicatorPeriod: number = 14,
  now: number = Date.now(),
): AIComparisonContext => {
  if (!assetA || !assetB) {
    throw new Error("Two asset contexts are required for comparison.");
  }

  if (assetA.symbol === assetB.symbol) {
    throw new Error("Please select two different cryptocurrencies to compare.");
  }

  if (assetA.timeframe !== assetB.timeframe) {
    throw new Error("Both cryptocurrencies must use the same timeframe.");
  }

  const insufficientReasons: string[] = [];
  const contextWarnings: string[] = [];

  for (const asset of [assetA, assetB]) {
    if (
      asset.candleCount < 2 ||
      asset.metrics.latestClose === null ||
      asset.metrics.percentageChange === null
    ) {
      insufficientReasons.push(
        `${asset.symbol} does not have enough completed candles for comparison.`,
      );
    }

    for (const warning of asset.contextWarnings) {
      contextWarnings.push(`${asset.symbol}: ${warning}`);
    }
  }

  return {
    timeframe: assetA.timeframe,
    indicatorPeriod,
    generatedAt: new Date(now).toISOString(),
    source: "binance-rest",
    assets: [assetA, assetB],
    hasSufficientData: insufficientReasons.length === 0,
    insufficientReasons,
    contextWarnings: [...new Set([...insufficientReasons, ...contextWarnings])],
    instructions: [...AI_INSTRUCTIONS],
  };
};

export interface DailySummaryAssetFailure {
  symbol: string;
  reason: string;
}

export interface DailySummarySampleCoverage {
  selectedCount: number;
  processedCount: number;
  insufficientOrMissingCount: number;
  selectedSymbols: string[];
  includedSymbols: string[];
  excludedAssets: DailySummaryAssetFailure[];
  isPartialSample: boolean;
  coverageNote: string;
}

export interface AIDailySummaryContext {
  timeframe: string;
  reportingPeriod: string;
  indicatorPeriod: number;
  generatedAt: string;
  source: "binance-rest";
  assets: AIContextPayload[];
  sampleCoverage: DailySummarySampleCoverage;
  contextWarnings: string[];
  instructions: string[];
}

export type DailySummaryAssetInput =
  | { symbol: string; status: "ok"; historicalData: HistoricalData }
  | { symbol: string; status: "error"; reason: string };

const REPORTING_PERIOD_LABELS: Record<string, string> = {
  "15m": "Last 100 completed 15-minute candles",
  "1h": "Last 100 completed 1-hour candles",
  "4h": "Last 100 completed 4-hour candles",
  "1d": "Last 100 completed 1-day candles",
  "1w": "Last 100 completed 1-week candles",
};

export const buildDailySummaryContext = (
  selectedSymbols: string[],
  assetInputs: DailySummaryAssetInput[],
  interval: string,
  indicatorPeriod: number = 14,
  now: number = Date.now(),
): AIDailySummaryContext => {
  if (!Array.isArray(selectedSymbols) || selectedSymbols.length === 0) {
    throw new Error("At least one cryptocurrency symbol must be selected.");
  }

  const normalizedSelected = Array.from(
    new Set(selectedSymbols.map((s) => s.trim().toUpperCase())),
  );

  const inputBySymbol = new Map<string, DailySummaryAssetInput>();
  for (const item of assetInputs) {
    inputBySymbol.set(item.symbol.trim().toUpperCase(), item);
  }

  const assets: AIContextPayload[] = [];
  const includedSymbols: string[] = [];
  const excludedAssets: DailySummaryAssetFailure[] = [];
  const contextWarnings: string[] = [];

  for (const symbol of normalizedSelected) {
    const entry = inputBySymbol.get(symbol);

    if (!entry) {
      const reason = "No market data result was returned for this asset.";
      excludedAssets.push({ symbol, reason });
      contextWarnings.push(`${symbol}: ${reason}`);
      continue;
    }

    if (entry.status === "error") {
      excludedAssets.push({ symbol, reason: entry.reason });
      contextWarnings.push(`${symbol}: ${entry.reason}`);
      continue;
    }

    try {
      const assetContext = buildAIContext(
        entry.historicalData,
        now,
        indicatorPeriod,
      );

      if (
        assetContext.candleCount < 2 ||
        assetContext.metrics.latestClose === null ||
        assetContext.metrics.percentageChange === null
      ) {
        const reason = "Insufficient completed candles for daily summary metrics.";
        excludedAssets.push({ symbol, reason });
        contextWarnings.push(`${symbol}: ${reason}`);
        continue;
      }

      assets.push(assetContext);
      includedSymbols.push(assetContext.symbol);

      for (const warning of assetContext.contextWarnings) {
        contextWarnings.push(`${assetContext.symbol}: ${warning}`);
      }
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : "Invalid historical data.";
      excludedAssets.push({ symbol, reason });
      contextWarnings.push(`${symbol}: ${reason}`);
    }
  }

  const selectedCount = normalizedSelected.length;
  const processedCount = assets.length;
  const insufficientOrMissingCount = excludedAssets.length;
  const isPartialSample =
    insufficientOrMissingCount > 0 || selectedCount < 10;

  const coverageNote = `This report summarizes ${processedCount} of ${selectedCount} selected asset(s) (${includedSymbols.join(", ") || "none"}). It reflects only the selected sample and must not be interpreted as the entire cryptocurrency market.`;

  if (insufficientOrMissingCount > 0) {
    contextWarnings.unshift(
      `${insufficientOrMissingCount} selected asset(s) excluded due to missing or insufficient data.`,
    );
  }

  return {
    timeframe: interval,
    reportingPeriod:
      REPORTING_PERIOD_LABELS[interval] ??
      `Last 100 completed ${interval} candles`,
    indicatorPeriod,
    generatedAt: new Date(now).toISOString(),
    source: "binance-rest",
    assets,
    sampleCoverage: {
      selectedCount,
      processedCount,
      insufficientOrMissingCount,
      selectedSymbols: normalizedSelected,
      includedSymbols,
      excludedAssets,
      isPartialSample,
      coverageNote,
    },
    contextWarnings: [...new Set(contextWarnings)],
    instructions: [...AI_INSTRUCTIONS],
  };
};
export const buildAIContext = (
  historicalData: HistoricalData,
  now: number = Date.now(),
  indicatorPeriod: number = 14,
): AIContextPayload => {
  if (
    !historicalData ||
    typeof historicalData.symbol !== "string" ||
    !historicalData.symbol.trim() ||
    typeof historicalData.interval !== "string" ||
    !historicalData.interval.trim()
  ) {
    throw new Error("Invalid historical data metadata");
  }

  if (!Number.isFinite(now)) {
    throw new Error("Invalid current timestamp");
  }

  if (
    !Number.isInteger(indicatorPeriod) ||
    indicatorPeriod <= 0
  ) {
    throw new Error("Indicator period must be a positive integer");
  }

  if (
    !Array.isArray(historicalData.candles) ||
    historicalData.candles.length === 0
  ) {
    throw new Error("Historical candles are required");
  }

  const candles = historicalData.candles;

  // Analyze the complete dataset before excluding forming candles
  const dataQuality = analyzeHistoricalDataQuality(
    candles,
    historicalData.interval,
    now,
  );

  // Only use candles that have completely closed
  const closedCandles = candles.filter(
    (candle) =>
      Number.isSafeInteger(candle.openTime) &&
      Number.isSafeInteger(candle.closeTime) &&
      candle.openTime <= now &&
      candle.closeTime < now,
  );

  const contextWarnings = [...dataQuality.warnings];

  if (closedCandles.length === 0) {
    contextWarnings.push("No completed candles available for analysis");
  }

  const closingPrices = closedCandles.map(
    (candle) => candle.close,
  );

  // Calculate indicators using completed candle prices only
  const indicators: IndicatorResult =
    closingPrices.length > 0
      ? calculateIndicatorsFromPrices(
          closingPrices,
          indicatorPeriod,
        )
      : {
          sma: null,
          ema: null,
          rsi: null,
        };

  const firstCandle = closedCandles[0];
  const latestCandle = closedCandles[closedCandles.length - 1];

  const highestPrice =
    closedCandles.length > 0
      ? Math.max(...closedCandles.map((candle) => candle.high))
      : null;

  const lowestPrice =
    closedCandles.length > 0
      ? Math.min(...closedCandles.map((candle) => candle.low))
      : null;

  const totalVolume = closedCandles.reduce(
    (total, candle) => total + candle.volume,
    0,
  );

  const percentageChange =
    firstCandle && latestCandle
      ? ((latestCandle.close - firstCandle.close) /
          firstCandle.close) *
        100
      : null;

  if (indicators.sma === null) {
    contextWarnings.push("SMA unavailable: insufficient historical data");
  }

  if (indicators.ema === null) {
    contextWarnings.push("EMA unavailable: insufficient historical data");
  }

  if (indicators.rsi === null) {
    contextWarnings.push("RSI unavailable: insufficient historical data");
  }

  return {
    symbol: historicalData.symbol.toUpperCase(),
    timeframe: historicalData.interval,
    generatedAt: new Date(now).toISOString(),
    source: "binance-rest",
    metrics: {
      firstClose: firstCandle?.close ?? null,
      latestClose: latestCandle?.close ?? null,
      highestPrice,
      lowestPrice,
      totalVolume,
      percentageChange,
    },
    indicators,
    dataQuality,
    candleCount: closedCandles.length,
    recentCandles: closedCandles.slice(-20),
    contextWarnings: [...new Set(contextWarnings)],
    instructions: [...AI_INSTRUCTIONS],
  };
};

const convertPriceValue = (
  value: number | null,
  rate: number,
): number | null => {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }

  return Number((value * rate).toFixed(6));
};

export const convertAIContextToInr = (
  context: AIContextPayload,
  usdtInrRate: number,
  rateUpdatedAt?: Date | string,
): AIContextPayload => {
  if (!Number.isFinite(usdtInrRate) || usdtInrRate <= 0) {
    throw new Error("USDT to INR conversion rate must be a positive number.");
  }

  const updatedAtIso =
    rateUpdatedAt instanceof Date
      ? rateUpdatedAt.toISOString()
      : typeof rateUpdatedAt === "string" && rateUpdatedAt.trim().length > 0
        ? rateUpdatedAt
        : undefined;

  return {
    ...context,
    currency: "INR",
    usdtInrRate,
    ...(updatedAtIso ? { conversionRateUpdatedAt: updatedAtIso } : {}),
    metrics: {
      firstClose: convertPriceValue(context.metrics.firstClose, usdtInrRate),
      latestClose: convertPriceValue(context.metrics.latestClose, usdtInrRate),
      highestPrice: convertPriceValue(context.metrics.highestPrice, usdtInrRate),
      lowestPrice: convertPriceValue(context.metrics.lowestPrice, usdtInrRate),
      totalVolume: context.metrics.totalVolume,
      percentageChange: context.metrics.percentageChange,
    },
    indicators: {
      sma: convertPriceValue(context.indicators.sma, usdtInrRate),
      ema: convertPriceValue(context.indicators.ema, usdtInrRate),
      rsi: context.indicators.rsi,
    },
    recentCandles: context.recentCandles.map((candle) => ({
      ...candle,
      open: Number((candle.open * usdtInrRate).toFixed(6)),
      high: Number((candle.high * usdtInrRate).toFixed(6)),
      low: Number((candle.low * usdtInrRate).toFixed(6)),
      close: Number((candle.close * usdtInrRate).toFixed(6)),
      quoteAssetVolume: Number((candle.quoteAssetVolume * usdtInrRate).toFixed(6)),
    })),
  };
};
