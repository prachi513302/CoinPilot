
export interface AnalyticsMetrics {
  price: number | null;
  priceChange: number | null;
  priceChangePercent: number | null;
  highPrice: number | null;
  lowPrice: number | null;
  volume: number | null;
  quoteVolume: number | null;
  weightedAvgPrice: number | null;
  tradeCount: number | null;
  bidPrice: number | null;
  askPrice: number | null;
}

export interface AnalyticsPayload {
  symbol: string;
  timeframe: string;
  metrics: AnalyticsMetrics;
  dataTimestamp: string;
  missingData: string[];
  source: "binance-websocket";
}
