import { EventEmitter } from "node:events";
import { getCryptoKlines, type Candle } from "./binanceService.js";

export interface MarketPrice {
  symbol: string;
  price: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  lastPrice: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  tradeCount?: number;
  bidPrice?: string;
  askPrice?: string;
  openPrice?: string;
  updatedAt: Date;
}

export interface CachedCandle extends Candle {
  isClosed?: boolean;
}

interface CandleCacheEntry {
  candles: CachedCandle[];
  fetchedAtMs: number;
  updatedAt: Date;
}

const CANDLE_CACHE_TTL_MS = 60_000;
const MAX_CACHED_CANDLES = 120;
const MAX_CANDLE_CACHE_ENTRIES = 100;

const marketPrices = new Map<string, MarketPrice>();
const candleCache = new Map<string, CandleCacheEntry>();
const inFlightCandleRequests = new Map<string, Promise<CachedCandle[]>>();

export const marketEvents = new EventEmitter();

export const updateMarketPrice = (
  ticker: Omit<MarketPrice, "updatedAt">
): void => {
  const price: MarketPrice = {
    ...ticker,
    symbol: ticker.symbol.toUpperCase(),
    updatedAt: new Date(),
  };

  marketPrices.set(price.symbol, price);
  marketEvents.emit("update", price);
};

export const getAllMarketPrices = (): MarketPrice[] => {
  return Array.from(marketPrices.values());
};

export const getMarketPrice = (symbol: string): MarketPrice | undefined => {
  return marketPrices.get(symbol.toUpperCase());
};

export const clearMarketCache = (): void => {
  marketPrices.clear();
  candleCache.clear();
  inFlightCandleRequests.clear();
};

export const setCachedCandles = (
  symbol: string,
  interval: string,
  candles: CachedCandle[],
  fetchedAtMs = Date.now()
): void => {
  const key = `${symbol.toUpperCase()}:${interval}`;
  if (!candleCache.has(key) && candleCache.size >= MAX_CANDLE_CACHE_ENTRIES) {
    const oldestKey = candleCache.keys().next().value;
    if (oldestKey !== undefined) {
      candleCache.delete(oldestKey);
    }
  }
  candleCache.set(key, {
    candles: candles.slice(-MAX_CACHED_CANDLES),
    fetchedAtMs,
    updatedAt: new Date(fetchedAtMs),
  });
};

export const getCachedCandles = (
  symbol: string,
  interval = "1h"
): { candles: CachedCandle[]; isFresh: boolean; updatedAt: Date | null } => {
  const key = `${symbol.toUpperCase()}:${interval}`;
  const entry = candleCache.get(key);
  if (!entry) {
    return { candles: [], isFresh: false, updatedAt: null };
  }

  return {
    candles: entry.candles,
    isFresh: Date.now() - entry.fetchedAtMs <= CANDLE_CACHE_TTL_MS,
    updatedAt: entry.updatedAt,
  };
};

export const upsertCachedKline = (
  symbol: string,
  interval: string,
  candle: CachedCandle
): void => {
  const key = `${symbol.toUpperCase()}:${interval}`;
  const entry = candleCache.get(key);
  if (!entry) {
    return;
  }

  const next = [...entry.candles];
  const lastIdx = next.length - 1;
  if (lastIdx >= 0 && next[lastIdx].openTime === candle.openTime) {
    next[lastIdx] = candle;
  } else if (lastIdx < 0 || candle.openTime > next[lastIdx].openTime) {
    next.push(candle);
    if (next.length > MAX_CACHED_CANDLES) {
      next.shift();
    }
  }

  const nowMs = Date.now();
  candleCache.set(key, {
    candles: next,
    fetchedAtMs: nowMs,
    updatedAt: new Date(nowMs),
  });
};

/**
 * Fetches candles only if missing or TTL-expired, coalescing concurrent
 * requests for the same (symbol, interval) to avoid redundant Binance calls.
 */
export const fetchAndCacheCandles = async (
  symbol: string,
  interval = "1h",
  limit = 100
): Promise<CachedCandle[]> => {
  const upperSymbol = symbol.toUpperCase();
  const key = `${upperSymbol}:${interval}`;
  const existing = getCachedCandles(upperSymbol, interval);

  if (existing.isFresh && existing.candles.length > 0) {
    return existing.candles;
  }

  const inFlight = inFlightCandleRequests.get(key);
  if (inFlight) {
    return inFlight;
  }

  const promise = (async () => {
    try {
      const nowMs = Date.now();
      const raw = await getCryptoKlines(upperSymbol, interval, limit);
      const tagged: CachedCandle[] = raw.map((c) => ({
        ...c,
        isClosed: c.closeTime <= nowMs,
      }));
      setCachedCandles(upperSymbol, interval, tagged, nowMs);
      return tagged;
    } catch {
      // Preserve stale cached candles on upstream failure
      return candleCache.get(key)?.candles ?? [];
    } finally {
      inFlightCandleRequests.delete(key);
    }
  })();

  inFlightCandleRequests.set(key, promise);
  return promise;
};

/**
 * Ensures candle cache is warm for the requested symbols with bounded concurrency.
 */
export const ensureKlinesCached = async (
  symbols: readonly string[],
  interval = "1h",
  limit = 100
): Promise<void> => {
  const missingOrStale = symbols.filter((symbol) => {
    const cached = getCachedCandles(symbol, interval);
    return !cached.isFresh || cached.candles.length === 0;
  });

  if (missingOrStale.length === 0) {
    return;
  }

  const batchSize = 4;
  for (let i = 0; i < missingOrStale.length; i += batchSize) {
    const batch = missingOrStale.slice(i, i + batchSize);
    await Promise.allSettled(
      batch.map((sym) => fetchAndCacheCandles(sym, interval, limit))
    );
  }
};
