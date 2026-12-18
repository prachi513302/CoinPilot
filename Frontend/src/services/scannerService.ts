import axios from "axios";
import { apiClient, extractApiErrorMessage } from "./api";

export type ScannerDirectionFilter = "all" | "bullish" | "bearish";
export type CrossoverFilter = "any" | "bullish" | "bearish";
export type ScannerInterval = "15m" | "1h" | "4h" | "1d";

export interface ScannerFilters {
  minChangePercent: number;
  direction: ScannerDirectionFilter;
  minVolume: number;
  crossover: CrossoverFilter;
  interval: ScannerInterval;
  onlyMatched: boolean;
}

export interface ScannerSignal {
  rule: "percentage_move" | "volume_threshold" | "ema_crossover";
  matched: boolean;
  status: "ok" | "insufficient_data";
  actualValue: number | string | null;
  threshold: number | string;
  direction?: "bullish" | "bearish" | "neutral" | "none";
  directionFilter?: ScannerDirectionFilter;
  unit?: "USDT_QUOTE";
  fastPeriod?: number;
  slowPeriod?: number;
  emaFast?: number | null;
  emaSlow?: number | null;
  prevEmaFast?: number | null;
  prevEmaSlow?: number | null;
  candleTime?: number | null;
  isNewCandleEvent?: boolean;
  explanation: string;
}

export interface ScannerResultItem {
  symbol: string;
  name: string;
  matched: boolean;
  currentPrice: number | null;
  previousPrice: number | null;
  priceChangePercent: number | null;
  volume: number | null;
  volumeUnit: "USDT_QUOTE";
  direction: "bullish" | "bearish" | "neutral";
  indicators: {
    interval: ScannerInterval;
    ema9: number | null;
    ema21: number | null;
    prevEma9: number | null;
    prevEma21: number | null;
    sma20: number | null;
    rsi14: number | null;
    candleCount: number;
    candleTime: number | null;
  };
  signals: ScannerSignal[];
  matchedRules: string[];
  evaluatedAt: string;
  dataUpdatedAt: string | null;
}

export interface ScannerEvaluationData {
  results: ScannerResultItem[];
  totalEvaluated: number;
  totalMatched: number;
  filters: ScannerFilters & { limit: number };
  volumeUnit: "USDT_QUOTE";
  feedStatus: {
    connected: boolean;
    stale: boolean;
    reconnectAttempts: number;
    lastMessageAt: string | null;
    lastError: string | null;
  };
  evaluatedAt: string;
}

export const getScannerResults = async (
  filters: ScannerFilters,
  signal?: AbortSignal
): Promise<ScannerEvaluationData> => {
  const token = localStorage.getItem("token");
  if (!token) {
    throw new Error("Please sign in to access the Market Scanner.");
  }

  try {
    const response = await apiClient.get<{
      success: boolean;
      message: string;
      data: ScannerEvaluationData;
    }>("/scanner", {
      params: {
        minChangePercent: filters.minChangePercent,
        direction: filters.direction,
        minVolume: filters.minVolume,
        crossover: filters.crossover,
        interval: filters.interval,
        onlyMatched: filters.onlyMatched,
      },
      signal,
    });

    if (!response.data.success || !response.data.data) {
      throw new Error(
        response.data.message || "Unable to load scanner results."
      );
    }

    return response.data.data;
  } catch (error) {
    if (axios.isCancel(error)) {
      throw error;
    }
    throw new Error(
      extractApiErrorMessage(error, "Unable to reach the scanner API.")
    );
  }
};
