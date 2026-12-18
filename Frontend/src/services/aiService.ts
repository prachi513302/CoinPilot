import { apiClient, extractApiErrorMessage } from "./api";

export type AIPromptTask =
  | "market-explanation"
  | "indicator-comparison"
  | "historical-summary";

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
  indicators: {
    sma: number | null;
    ema: number | null;
    rsi: number | null;
  };
  dataQuality: {
    isValid: boolean;
    warnings: string[];
  };
  candleCount: number;
  recentCandles: {
    openTime: number;
    close: number;
  }[];
  contextWarnings: string[];
  instructions: string[];
}

export interface PreparedAIRequest {
  status: "ready";
  task: AIPromptTask;
  context: AIContextPayload;
  preparedAt: string;
}

export interface GeneratedAIInsights {
  status: "accepted";
  symbol: string;
  interval: string;
  task: AIPromptTask;
  provider: string;
  model: string;
  response: string;
  context: AIContextPayload;
  generatedAt: string;
  warnings: string[];
}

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

export interface GeneratedCoinComparison {
  status: "accepted";
  timeframe: string;
  indicatorPeriod: number;
  provider: string;
  model: string;
  response: string;
  context: AIComparisonContext;
  generatedAt: string;
  warnings: string[];
}

export interface DailySummarySampleCoverage {
  selectedCount: number;
  processedCount: number;
  insufficientOrMissingCount: number;
  selectedSymbols: string[];
  includedSymbols: string[];
  excludedAssets: {
    symbol: string;
    reason: string;
  }[];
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

export interface GeneratedDailySummary {
  status: "accepted";
  timeframe: string;
  reportingPeriod: string;
  indicatorPeriod: number;
  provider: string;
  model: string;
  response: string;
  context: AIDailySummaryContext;
  generatedAt: string;
  warnings: string[];
}

interface AIResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

async function postAIRequest<T>(
  path: string,
  body: Record<string, unknown>,
  fallbackError: string,
  timeout = 90000
): Promise<T> {
  try {
    const response = await apiClient.post<AIResponse<T>>(path, body, {
      timeout,
    });

    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || fallbackError);
    }

    return response.data.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, fallbackError));
  }
}

export const prepareAIInsights = (
  symbol: string,
  interval: string,
  task: AIPromptTask,
  indicatorPeriod: number
): Promise<PreparedAIRequest> =>
  postAIRequest<PreparedAIRequest>(
    "/ai/prepare",
    { symbol, interval, task, indicatorPeriod },
    "Unable to connect to the AI preparation service.",
    30000
  );

export const generateAIInsights = (
  symbol: string,
  interval: string,
  task: AIPromptTask,
  indicatorPeriod: number
): Promise<GeneratedAIInsights> =>
  postAIRequest<GeneratedAIInsights>(
    "/ai/generate",
    { symbol, interval, task, indicatorPeriod },
    "Unable to connect to the AI explanation service."
  );

export const compareCoins = (
  symbolA: string,
  symbolB: string,
  interval: string,
  indicatorPeriod: number
): Promise<GeneratedCoinComparison> =>
  postAIRequest<GeneratedCoinComparison>(
    "/ai/compare",
    { symbolA, symbolB, interval, indicatorPeriod },
    "Unable to connect to the AI comparison service."
  );

export const generateDailySummary = (params: {
  symbols: string[];
  useWatchlist?: boolean;
  interval: string;
  indicatorPeriod: number;
}): Promise<GeneratedDailySummary> =>
  postAIRequest<GeneratedDailySummary>(
    "/ai/daily-summary",
    params,
    "Unable to connect to the daily market summary service."
  );
