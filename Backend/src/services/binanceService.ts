import binanceClient from "../config/binance.js";
import {
  isSupportedBinanceInterval,
  isValidSymbolFormat,
} from "../config/supportedSymbols.js";

// Current price response
interface BinancePrice {
  symbol: string;
  price: string;
}

// 24-hour ticker response
interface BinanceTicker {
  symbol: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  lastPrice: string;
  openPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  bidPrice: string;
  askPrice: string;
  count: number;
}

// Structured candlestick data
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

// Binance raw Kline format
type BinanceKline = [
  number,
  string,
  string,
  string,
  string,
  string,
  number,
  string,
  number,
  string,
  string,
  string
];

// Validate cryptocurrency symbol
const validateSymbol = (symbol: string): string => {
  if (!isValidSymbolFormat(symbol)) {
    throw new Error("Invalid cryptocurrency symbol");
  }

  return symbol.trim().toUpperCase();
};

// Fetch current cryptocurrency price
export const getCryptoPrice = async (
  symbol: string
): Promise<BinancePrice> => {
  const formattedSymbol = validateSymbol(symbol);

  try {
    const response = await binanceClient.get<BinancePrice>(
      "/api/v3/ticker/price",
      {
        params: { symbol: formattedSymbol }
      }
    );

    const price = response.data;

    if (!price.symbol || !price.price || Number(price.price) <= 0) {
      throw new Error("Invalid price data received from Binance");
    }

    return price;
  } catch (error) {
    console.error("Binance Price Error:", error);
    throw new Error("Unable to fetch cryptocurrency price");
  }
};

// Fetch 24-hour cryptocurrency ticker
export const getCryptoTicker = async (
  symbol: string
): Promise<BinanceTicker> => {
  const formattedSymbol = validateSymbol(symbol);

  try {
    const response = await binanceClient.get<BinanceTicker>(
      "/api/v3/ticker/24hr",
      {
        params: { symbol: formattedSymbol }
      }
    );

    const ticker = response.data;

    if (
      !ticker.symbol ||
      !ticker.lastPrice ||
      Number(ticker.lastPrice) <= 0 ||
      !Number.isFinite(Number(ticker.priceChangePercent))
    ) {
      throw new Error("Invalid ticker data received from Binance");
    }

    return ticker;
  } catch (error) {
    console.error("Binance Ticker Error:", error);
    throw new Error("Unable to fetch 24-hour ticker");
  }
};

// Fetch historical Kline data
export const getCryptoKlines = async (
  symbol: string,
  interval: string = "1d",
  limit: number = 30
): Promise<Candle[]> => {

  const formattedSymbol = validateSymbol(symbol);

  if (!isSupportedBinanceInterval(interval)) {
    throw new Error("Invalid Kline interval");
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error("Kline limit must be between 1 and 1000");
  }

  try {
    const response = await binanceClient.get<BinanceKline[]>(
      "/api/v3/klines",
      {
        params: {
          symbol: formattedSymbol,
          interval,
          limit
        }
      }
    );

    const klines = response.data;

    if (!Array.isArray(klines)) {
      throw new Error("Invalid Kline data received from Binance");
    }

    // Convert Binance arrays into structured candle objects
    const candles: Candle[] = klines.map((kline) => ({
      openTime: kline[0],
      open: Number(kline[1]),
      high: Number(kline[2]),
      low: Number(kline[3]),
      close: Number(kline[4]),
      volume: Number(kline[5]),
      closeTime: kline[6],
      quoteAssetVolume: Number(kline[7]),
      numberOfTrades: kline[8],
      takerBuyBaseVolume: Number(kline[9]),
      takerBuyQuoteVolume: Number(kline[10])
    }));

    // Validate converted candle records
    for (const candle of candles) {
      const values = [
        candle.open,
        candle.high,
        candle.low,
        candle.close,
        candle.volume
      ];

      if (
        values.some((value) => !Number.isFinite(value)) ||
        candle.open <= 0 ||
        candle.high <= 0 ||
        candle.low <= 0 ||
        candle.close <= 0 ||
        candle.volume < 0
      ) {
        throw new Error("Invalid candle values received from Binance");
      }
    }

    return candles;
  } catch (error) {
    console.error("Binance Klines Error:", error);
    throw new Error("Unable to fetch historical market data");
  }
};
