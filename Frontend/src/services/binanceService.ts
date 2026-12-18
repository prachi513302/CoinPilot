import axios from "axios";
import { apiClient, extractApiErrorMessage } from "./api";

// Current cryptocurrency price
export interface CryptoPrice {
  symbol: string;
  price: string;
}

// Historical candlestick data
export interface Candle {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
  quoteAssetVolume: number;
  numberOfTrades: number;
  takerBuyBaseVolume: number;
  takerBuyQuoteVolume: number;
}

// Supported Binance intervals
export type KlineInterval =
  | "1m"
  | "3m"
  | "5m"
  | "15m"
  | "30m"
  | "1h"
  | "2h"
  | "4h"
  | "6h"
  | "8h"
  | "12h"
  | "1d"
  | "3d"
  | "1w"
  | "1M";

// Standard backend response
interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

// Fetch current cryptocurrency price
export const getCryptoPrice = async (
  symbol: string
): Promise<CryptoPrice> => {
  try {
    const response = await apiClient.get<ApiResponse<CryptoPrice>>(
      `/market/price/${symbol.toUpperCase()}`
    );

    return response.data.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(
        extractApiErrorMessage(error, "Unable to fetch cryptocurrency price")
      );
    }

    throw new Error("Something went wrong");
  }
};

// Fetch historical Kline candles
export const getCryptoKlines = async (
  symbol: string,
  interval: KlineInterval = "1h",
  limit: number = 100
): Promise<Candle[]> => {
  try {
    const response = await apiClient.get<ApiResponse<Candle[]>>(
      `/market/klines/${symbol.toUpperCase()}`,
      {
        params: {
          interval,
          limit,
        },
      }
    );

    if (
      !response.data.success ||
      !Array.isArray(response.data.data)
    ) {
      throw new Error("Invalid historical candle response");
    }

    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to fetch historical candle data")
    );
  }
};
