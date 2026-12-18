
import WebSocket from "ws";
import { EventEmitter } from "node:events";
import {
  DEFAULT_SCANNER_INTERVAL,
  isSupportedBinanceInterval,
  isValidSymbolFormat,
  SUPPORTED_SYMBOLS,
} from "../config/supportedSymbols.js";
import {
  updateMarketPrice,
  upsertCachedKline,
} from "./marketDataService.js";

const BINANCE_WS_URL = "wss://stream.binance.com:9443/ws";

const TICKER_STREAMS = SUPPORTED_SYMBOLS.map(
  (symbol) => `${symbol.toLowerCase()}@ticker`
);

const SCANNER_KLINE_STREAMS = SUPPORTED_SYMBOLS.map(
  (symbol) => `${symbol.toLowerCase()}@kline_${DEFAULT_SCANNER_INTERVAL}`
);
const SCANNER_KLINE_STREAM_SET = new Set(SCANNER_KLINE_STREAMS);

const STALE_WATCHDOG_CHECK_MS = 30_000;
const STALE_CONNECTION_THRESHOLD_MS = 60_000;

export interface LiveCandle {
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

export interface LiveKlineUpdate {
  symbol: string;
  interval: string;
  candle: LiveCandle;
  isClosed: boolean;
}

export const klineEvents = new EventEmitter();
// Emits connection lifecycle events for the Binance market websocket.
// "reconnected" is emitted after a successful reconnect (not the first connect).
export const binanceEvents = new EventEmitter();

let binanceSocket: WebSocket | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let watchdogTimer: NodeJS.Timeout | null = null;
let started = false;
let hasConnectedBefore = false;
let reconnectAttempts = 0;
let lastMessageAt: Date | null = null;
let lastError: string | null = null;
let requestId = 1;

const activeKlineStreams = new Set<string>();

interface BinanceTickerMessage {
  e?: string;
  s?: string;
  p?: string;
  P?: string;
  w?: string;
  c?: string;
  o?: string;
  h?: string;
  l?: string;
  v?: string;
  q?: string;
  n?: number;
}

interface BinanceKlineMessage {
  e?: string;
  s?: string;
  k?: {
    t: number;
    T: number;
    s: string;
    i: string;
    o: string;
    c: string;
    h: string;
    l: string;
    v: string;
    q: string;
    n: number;
    V: string;
    Q: string;
    x: boolean;
  };
}

const sendSubscription = (
  method: "SUBSCRIBE" | "UNSUBSCRIBE",
  streams: string[]
): void => {
  if (
    !binanceSocket ||
    binanceSocket.readyState !== WebSocket.OPEN ||
    streams.length === 0
  ) {
    return;
  }

  binanceSocket.send(
    JSON.stringify({
      method,
      params: streams,
      id: requestId++,
    })
  );
};

export const subscribeKlineStream = (
  symbol: string,
  interval: string
): boolean => {
  if (!isValidSymbolFormat(symbol) || !isSupportedBinanceInterval(interval)) {
    return false;
  }

  const normalizedSymbol = symbol.trim().toLowerCase();
  const normalizedInterval = interval.trim();
  const stream = `${normalizedSymbol}@kline_${normalizedInterval}`;

  if (activeKlineStreams.has(stream)) {
    return true;
  }

  activeKlineStreams.add(stream);

  sendSubscription("SUBSCRIBE", [stream]);

  console.log(`Subscribed to Binance Kline: ${stream}`);

  return true;
};

export const unsubscribeKlineStream = (
  symbol: string,
  interval: string
): void => {
  const stream =
    `${symbol.trim().toLowerCase()}@kline_${interval.trim()}`;

  if (!activeKlineStreams.has(stream)) {
    return;
  }

  activeKlineStreams.delete(stream);

  // Keep scanner's default 1h kline streams active on Binance even after chart viewers leave.
  if (!SCANNER_KLINE_STREAM_SET.has(stream)) {
    sendSubscription("UNSUBSCRIBE", [stream]);
    console.log(`Unsubscribed from Binance Kline: ${stream}`);
  }
};

const processTicker = (marketData: BinanceTickerMessage): void => {
  if (
    marketData.e !== "24hrTicker" ||
    !marketData.s ||
    !marketData.c
  ) {
    return;
  }

  updateMarketPrice({
    symbol: marketData.s,
    price: marketData.c,
    priceChange: marketData.p ?? "0",
    priceChangePercent: marketData.P ?? "0",
    weightedAvgPrice: marketData.w ?? marketData.c,
    lastPrice: marketData.c,
    openPrice: marketData.o ?? marketData.c,
    highPrice: marketData.h ?? marketData.c,
    lowPrice: marketData.l ?? marketData.c,
    volume: marketData.v ?? "0",
    quoteVolume: marketData.q ?? "0",
    tradeCount: marketData.n,
  });
};

const processKline = (message: BinanceKlineMessage): void => {
  if (
    message.e !== "kline" ||
    !message.s ||
    !message.k
  ) {
    return;
  }

  const kline = message.k;

  const update: LiveKlineUpdate = {
    symbol: message.s,
    interval: kline.i,
    isClosed: kline.x,
    candle: {
      openTime: kline.t,
      open: Number(kline.o),
      high: Number(kline.h),
      low: Number(kline.l),
      close: Number(kline.c),
      volume: Number(kline.v),
      closeTime: kline.T,
      quoteAssetVolume: Number(kline.q),
      numberOfTrades: kline.n,
      takerBuyBaseVolume: Number(kline.V),
      takerBuyQuoteVolume: Number(kline.Q),
    },
  };

  upsertCachedKline(update.symbol, update.interval, {
    ...update.candle,
    isClosed: update.isClosed,
  });

  klineEvents.emit("update", update);
};

const connect = (): void => {
  if (!started) {
    return;
  }

  if (
    binanceSocket &&
    (binanceSocket.readyState === WebSocket.OPEN ||
      binanceSocket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  console.log("Connecting to Binance WebSocket...");

  binanceSocket = new WebSocket(BINANCE_WS_URL);

  binanceSocket.on("open", () => {
    const wasReconnect = hasConnectedBefore;
    hasConnectedBefore = true;
    reconnectAttempts = 0;
    lastError = null;
    lastMessageAt = new Date();

    console.log(
      wasReconnect
        ? "Reconnected to Binance WebSocket"
        : "Connected to Binance WebSocket"
    );

    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }

    // Re-subscribe ticker streams, scanner kline streams, and any active chart kline streams.
    sendSubscription("SUBSCRIBE", [
      ...TICKER_STREAMS,
      ...SCANNER_KLINE_STREAMS,
      ...activeKlineStreams,
    ]);

    if (wasReconnect) {
      binanceEvents.emit("reconnected");
    }
  });

  binanceSocket.on("message", (data) => {
    try {
      lastMessageAt = new Date();
      const message = JSON.parse(
        data.toString()
      ) as BinanceTickerMessage & BinanceKlineMessage;

      if (message.e === "24hrTicker") {
        processTicker(message);
      } else if (message.e === "kline") {
        processKline(message);
      }
    } catch (error) {
      console.error(
        "Error processing Binance data:",
        error
      );
    }
  });

  binanceSocket.on("error", (error) => {
    lastError = error.message;
    console.error("Binance WebSocket Error:", error.message);
  });

  binanceSocket.on("close", () => {
    console.log("Binance WebSocket Disconnected");

    binanceSocket = null;

    if (started && !reconnectTimer) {
      const delayMs = Math.min(1500 * Math.pow(2, reconnectAttempts), 30000);
      reconnectAttempts += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delayMs);
    }
  });
};

export const connectBinanceWebSocket = (): void => {
  if (started) {
    console.log("Binance WebSocket already initialized");
    return;
  }

  started = true;
  connect();

  if (!watchdogTimer) {
    watchdogTimer = setInterval(() => {
      if (
        started &&
        binanceSocket?.readyState === WebSocket.OPEN &&
        lastMessageAt &&
        Date.now() - lastMessageAt.getTime() > STALE_CONNECTION_THRESHOLD_MS
      ) {
        console.warn("Binance WebSocket stale; terminating to reconnect.");
        try {
          binanceSocket.terminate();
        } catch {
          // Ignore termination error; close handler will trigger reconnect
        }
      }
    }, STALE_WATCHDOG_CHECK_MS);
    watchdogTimer.unref();
  }
};

export const stopBinanceWebSocket = (): void => {
  started = false;
  if (watchdogTimer) {
    clearInterval(watchdogTimer);
    watchdogTimer = null;
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (binanceSocket) {
    binanceSocket.removeAllListeners();
    try {
      binanceSocket.terminate();
    } catch {
      // Ignore shutdown termination errors
    }
    binanceSocket = null;
  }
};

export const getBinanceSocketStatus = () => {
  const connected = binanceSocket?.readyState === WebSocket.OPEN;
  const stale =
    !connected ||
    !lastMessageAt ||
    Date.now() - lastMessageAt.getTime() > 30_000;

  return {
    connected,
    stale,
    reconnectAttempts,
    lastMessageAt: lastMessageAt ? lastMessageAt.toISOString() : null,
    lastError,
  };
};
