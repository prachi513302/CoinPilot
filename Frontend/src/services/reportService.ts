import { apiClient, extractApiErrorMessage } from "./api";
import type {
  AIContextMetrics,
  GeneratedAIInsights,
  GeneratedCoinComparison,
  GeneratedDailySummary,
} from "./aiService";

export type ReportType =
  | "coin-explanation"
  | "coin-comparison"
  | "daily-summary";

export interface SavedReportMetricEntry {
  symbol: string;
  candleCount: number;
  currency?: "USDT" | "INR";
  metrics: AIContextMetrics;
  indicators: {
    sma: number | null;
    ema: number | null;
    rsi: number | null;
  };
}

export interface SaveReportInput {
  reportType: ReportType;
  symbols: string[];
  timeframe: string;
  reportingPeriod?: string;
  indicatorPeriod: number;
  marketDataSnapshot: Record<string, unknown>;
  metricsAndIndicators: SavedReportMetricEntry[];
  aiResponse: string;
  provider: string;
  modelName: string;
  generatedAt: string;
  warnings: string[];
}

export interface SavedReport {
  _id: string;
  userId: string;
  reportType: ReportType;
  symbols: string[];
  timeframe: string;
  reportingPeriod?: string;
  indicatorPeriod: number;
  marketDataSnapshot: Record<string, unknown>;
  metricsAndIndicators: SavedReportMetricEntry[];
  aiResponse: string;
  provider: string;
  modelName: string;
  generatedAt: string;
  warnings: string[];
  createdAt: string;
  updatedAt: string;
}

interface ReportResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

function ensureAuthenticated(): void {
  if (!localStorage.getItem("token")) {
    throw new Error("Please sign in to access saved reports.");
  }
}

export const saveReport = async (
  input: SaveReportInput
): Promise<SavedReport> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.post<ReportResponse<SavedReport>>(
      "/reports",
      input
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(response.data.message || "Unable to save report.");
    }

    return response.data.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, "Unable to save report."));
  }
};

export const getSavedReports = async (
  reportType?: ReportType
): Promise<SavedReport[]> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.get<ReportResponse<SavedReport[]>>(
      "/reports",
      {
        params: reportType ? { reportType } : undefined,
      }
    );

    if (!response.data.success || !Array.isArray(response.data.data)) {
      throw new Error(
        response.data.message || "Unable to fetch saved reports."
      );
    }

    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to fetch saved reports.")
    );
  }
};

export const getSavedReportById = async (id: string): Promise<SavedReport> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.get<ReportResponse<SavedReport>>(
      `/reports/${encodeURIComponent(id)}`
    );

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Unable to fetch saved report."
      );
    }

    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to fetch saved report.")
    );
  }
};

export function buildExplanationReportInput(
  result: GeneratedAIInsights,
  indicatorPeriod: number
): SaveReportInput {
  const { context } = result;
  return {
    reportType: "coin-explanation",
    symbols: [context.symbol],
    timeframe: context.timeframe,
    indicatorPeriod,
    marketDataSnapshot: {
      source: context.source,
      generatedAt: context.generatedAt,
      candleCount: context.candleCount,
      ...(context.currency ? { currency: context.currency } : {}),
      ...(context.usdtInrRate ? { usdtInrRate: context.usdtInrRate } : {}),
      dataQuality: context.dataQuality,
      recentCandles: context.recentCandles,
    },
    metricsAndIndicators: [
      {
        symbol: context.symbol,
        candleCount: context.candleCount,
        ...(context.currency ? { currency: context.currency } : {}),
        metrics: context.metrics,
        indicators: context.indicators,
      },
    ],
    aiResponse: result.response,
    provider: result.provider,
    modelName: result.model,
    generatedAt: result.generatedAt,
    warnings: Array.from(
      new Set([...result.warnings, ...(context.contextWarnings ?? [])])
    ),
  };
}

export function buildComparisonReportInput(
  result: GeneratedCoinComparison
): SaveReportInput {
  const { context } = result;
  return {
    reportType: "coin-comparison",
    symbols: context.assets.map((asset) => asset.symbol),
    timeframe: result.timeframe,
    indicatorPeriod: result.indicatorPeriod,
    marketDataSnapshot: {
      source: context.source,
      generatedAt: context.generatedAt,
      timeframe: context.timeframe,
      hasSufficientData: context.hasSufficientData,
      assets: context.assets.map((asset) => ({
        symbol: asset.symbol,
        candleCount: asset.candleCount,
        dataQuality: asset.dataQuality,
        recentCandles: asset.recentCandles,
      })),
    },
    metricsAndIndicators: context.assets.map((asset) => ({
      symbol: asset.symbol,
      candleCount: asset.candleCount,
      metrics: asset.metrics,
      indicators: asset.indicators,
    })),
    aiResponse: result.response,
    provider: result.provider,
    modelName: result.model,
    generatedAt: result.generatedAt,
    warnings: Array.from(
      new Set([...result.warnings, ...(context.contextWarnings ?? [])])
    ),
  };
}

export function buildDailySummaryReportInput(
  result: GeneratedDailySummary
): SaveReportInput {
  const { context } = result;
  return {
    reportType: "daily-summary",
    symbols: context.sampleCoverage.selectedSymbols,
    timeframe: result.timeframe,
    reportingPeriod: result.reportingPeriod,
    indicatorPeriod: result.indicatorPeriod,
    marketDataSnapshot: {
      source: context.source,
      generatedAt: context.generatedAt,
      reportingPeriod: context.reportingPeriod,
      sampleCoverage: context.sampleCoverage,
      assets: context.assets.map((asset) => ({
        symbol: asset.symbol,
        candleCount: asset.candleCount,
        dataQuality: asset.dataQuality,
        recentCandles: asset.recentCandles,
      })),
    },
    metricsAndIndicators: context.assets.map((asset) => ({
      symbol: asset.symbol,
      candleCount: asset.candleCount,
      metrics: asset.metrics,
      indicators: asset.indicators,
    })),
    aiResponse: result.response,
    provider: result.provider,
    modelName: result.model,
    generatedAt: result.generatedAt,
    warnings: Array.from(
      new Set([...result.warnings, ...(context.contextWarnings ?? [])])
    ),
  };
}
