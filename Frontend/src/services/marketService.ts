
import { apiClient, extractApiErrorMessage } from "./api";

export interface CryptoTicker {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  lastPrice: string;
  openPrice?: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  bidPrice?: string;
  askPrice?: string;
  count?: number;
  tradeCount?: number;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export const getMarketTicker = async (
  symbol: string
): Promise<CryptoTicker> => {
  try {
    const response = await apiClient.get<ApiResponse<CryptoTicker>>(
      `/market/ticker/${symbol}`,
      { timeout: 10000 }
    );

    if (!response.data.success || !response.data.data) {
      throw new Error("Invalid market data received");
    }

    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to connect to market server")
    );
  }
};
