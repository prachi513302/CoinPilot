
import { useEffect, useState } from "react";
import { io, type Socket } from "socket.io-client";

import type {
  Candle,
  KlineInterval,
} from "./binanceService";

// --------------------------------------------------
// LIVE TICKER INTERFACE
// --------------------------------------------------

export interface LiveTicker {
  symbol: string;
  price: string;
  priceChange: string;
  priceChangePercent: string;
  weightedAvgPrice: string;
  lastPrice: string;
  openPrice?: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  tradeCount?: number;
  bidPrice?: string;
  askPrice?: string;
  updatedAt?: string;
}

// --------------------------------------------------
// LIVE KLINE INTERFACE
// --------------------------------------------------

export interface LiveKlineUpdate {
  symbol: string;
  interval: string;
  candle: Candle;
  isClosed: boolean;
}

// --------------------------------------------------
// PRICE ALERT NOTIFICATION INTERFACE
// --------------------------------------------------

export interface AlertTriggered {
  alertId: string;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  triggeredPrice: number;
  triggeredAt: string;
  message: string;
}

// --------------------------------------------------
// CONNECTION STATUS
// --------------------------------------------------

type LiveStatus =
  | "connecting"
  | "live"
  | "disconnected";

// --------------------------------------------------
// LISTENER TYPES
// --------------------------------------------------

type MarketListener = (
  prices: LiveTicker[],
  status: LiveStatus
) => void;

type KlineListener = (
  update: LiveKlineUpdate
) => void;

type AlertListener = (
  alert: AlertTriggered
) => void;

// --------------------------------------------------
// LISTENERS
// --------------------------------------------------

const marketListeners = new Set<MarketListener>();
const tickerListeners = new Map<string, Set<(ticker: LiveTicker | null) => void>>();

const klineListeners = new Map<
  string,
  Set<KlineListener>
>();

const alertListeners = new Set<AlertListener>();

// --------------------------------------------------
// MARKET PRICE STORAGE
// --------------------------------------------------

const prices = new Map<string, LiveTicker>();

// --------------------------------------------------
// SOCKET CONNECTION
// --------------------------------------------------

let socket: Socket | null = null;
let socketToken: string | null = null;
let notifyTimer: ReturnType<typeof setTimeout> | null = null;

const MARKET_NOTIFY_THROTTLE_MS = 250;

let status: LiveStatus = "disconnected";

// --------------------------------------------------
// GET BACKEND URL
// --------------------------------------------------

const getSocketUrl = (): string => {
  const apiBase = import.meta.env.VITE_API_BASE_URL;

  if (!apiBase) {
    return window.location.origin;
  }

  return new URL(apiBase, window.location.origin).origin;
};

// --------------------------------------------------
// GET AUTH TOKEN
// --------------------------------------------------

const getAuthToken = (): string | null => {
  return localStorage.getItem("token");
};

// --------------------------------------------------
// CHECK ACTIVE LISTENERS
// --------------------------------------------------

const hasActiveListeners = (): boolean => {
  return (
    marketListeners.size > 0 ||
    tickerListeners.size > 0 ||
    klineListeners.size > 0 ||
    alertListeners.size > 0
  );
};

// --------------------------------------------------
// NOTIFY MARKET LISTENERS
// --------------------------------------------------

const flushMarketListeners = (): void => {
  if (notifyTimer !== null) {
    clearTimeout(notifyTimer);
    notifyTimer = null;
  }

  if (marketListeners.size === 0) {
    return;
  }

  const snapshot = Array.from(prices.values());

  marketListeners.forEach((listener) => {
    listener(snapshot, status);
  });
};

const notifyMarketListeners = (immediate = false): void => {
  if (immediate) {
    flushMarketListeners();
    return;
  }

  if (notifyTimer === null && marketListeners.size > 0) {
    notifyTimer = setTimeout(() => {
      flushMarketListeners();
    }, MARKET_NOTIFY_THROTTLE_MS);
  }
};

const notifyTickerListeners = (symbol: string): void => {
  const upper = symbol.toUpperCase();
  const listeners = tickerListeners.get(upper);
  if (!listeners || listeners.size === 0) {
    return;
  }
  const ticker = prices.get(upper) ?? null;
  listeners.forEach((listener) => listener(ticker));
};

// --------------------------------------------------
// APPLY TICKER UPDATE
// --------------------------------------------------

const applyTicker = (ticker: LiveTicker): void => {
  const symbol = ticker.symbol.toUpperCase();

  prices.set(symbol, {
    ...ticker,
    symbol,
    lastPrice: ticker.lastPrice || ticker.price,
    price: ticker.price || ticker.lastPrice,
  });

  notifyTickerListeners(symbol);
};

// --------------------------------------------------
// DISCONNECT IF NO LISTENERS
// --------------------------------------------------

const disconnectIfUnused = (
  currentSocket: Socket | null
): void => {
  if (
    currentSocket &&
    !hasActiveListeners() &&
    socket === currentSocket
  ) {
    currentSocket.disconnect();

    socket = null;
    socketToken = null;

    status = "disconnected";

    flushMarketListeners();
  }
};

export const resetLiveMarketSocket = (): void => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }

  socketToken = null;
  prices.clear();
  status = "disconnected";
  flushMarketListeners();
};

// --------------------------------------------------
// CONNECT SOCKET.IO
// --------------------------------------------------

const connect = (): Socket => {
  const token = getAuthToken();

  if (socket && socketToken === token) {
    return socket;
  }

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  status = "connecting";
  socketToken = token;

  socket = io(getSocketUrl(), {
    auth: token ? { token } : undefined,

    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000,

    transports: ["polling", "websocket"],
  });

  // ----------------------------------------------
  // SUCCESSFUL CONNECTION
  // ----------------------------------------------

  socket.on("connect", () => {
    console.log(
      "Socket.IO Connected:",
      socket?.id
    );

    status = "live";

    notifyMarketListeners(true);

    // Restore Kline subscriptions after reconnection.
    klineListeners.forEach((_listeners, key) => {
      const [symbol, interval] = key.split("|");

      socket?.emit("market:subscribe-kline", {
        symbol,
        interval,
      });
    });
  });

  // ----------------------------------------------
  // DISCONNECTION
  // ----------------------------------------------

  socket.on("disconnect", (reason) => {
    console.log(
      "Socket.IO Disconnected:",
      reason
    );

    status = "disconnected";

    notifyMarketListeners(true);
  });

  // ----------------------------------------------
  // CONNECTION ERRORS
  // ----------------------------------------------

  socket.on("connect_error", (error) => {
    console.error(
      "Socket.IO Connection Error:",
      error.message
    );
    if (
      error.message === "Authentication required." ||
      error.message === "Invalid or expired token." ||
      error.message === "Invalid authentication token."
    ) {
      socket?.disconnect();
      socket = null;
      socketToken = null;
    }

    status = "disconnected";

    notifyMarketListeners(true);
  });

  // ----------------------------------------------
  // INITIAL MARKET SNAPSHOT
  // ----------------------------------------------

  socket.on(
    "market:snapshot",
    (snapshot: LiveTicker[]) => {
      prices.clear();

      snapshot.forEach(applyTicker);

      status = "live";

      notifyMarketListeners(true);
    }
  );

  // ----------------------------------------------
  // LIVE MARKET PRICE
  // ----------------------------------------------

  socket.on(
    "market:price",
    (ticker: LiveTicker) => {
      applyTicker(ticker);

      status = "live";

      notifyMarketListeners();
    }
  );

  // ----------------------------------------------
  // LIVE KLINE UPDATE
  // ----------------------------------------------

  socket.on(
    "market:kline",
    (update: LiveKlineUpdate) => {
      const key =
        `${update.symbol.toUpperCase()}|${update.interval}`;

      const listeners = klineListeners.get(key);

      listeners?.forEach((listener) => {
        listener(update);
      });
    }
  );

  // ----------------------------------------------
  // PRICE ALERT TRIGGERED
  // ----------------------------------------------

  socket.on(
    "alert:triggered",
    (alert: AlertTriggered) => {
      console.log(
        "PRICE ALERT TRIGGERED:",
        alert
      );

      alertListeners.forEach((listener) => {
        listener(alert);
      });
    }
  );

  // ----------------------------------------------
  // BACKEND ERRORS
  // ----------------------------------------------

  socket.on(
    "market:error",
    (error: { message: string }) => {
      console.error(
        "Market socket error:",
        error.message
      );
    }
  );

  // ----------------------------------------------
  // SUBSCRIPTION CONFIRMATION
  // ----------------------------------------------

  socket.on(
    "market:subscription-confirmed",
    (data: {
      symbol: string;
      interval: string;
    }) => {
      console.log(
        "Kline subscription confirmed:",
        data.symbol,
        data.interval
      );
    }
  );

  return socket;
};

// --------------------------------------------------
// SUBSCRIBE TO MARKET PRICES
// --------------------------------------------------

export const subscribeLiveMarket = (
  listener: MarketListener
) => {
  marketListeners.add(listener);

  listener(
    Array.from(prices.values()),
    status
  );

  const currentSocket = connect();

  return () => {
    marketListeners.delete(listener);

    disconnectIfUnused(currentSocket);
  };
};

// --------------------------------------------------
// SUBSCRIBE TO A SINGLE SYMBOL TICKER
// --------------------------------------------------

export const subscribeLiveTicker = (
  symbol: string,
  listener: (ticker: LiveTicker | null) => void
) => {
  const upper = symbol.toUpperCase();
  if (!tickerListeners.has(upper)) {
    tickerListeners.set(upper, new Set());
  }

  const listeners = tickerListeners.get(upper)!;
  listeners.add(listener);

  const existing = prices.get(upper);
  if (existing) {
    listener(existing);
  }

  const currentSocket = connect();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      tickerListeners.delete(upper);
    }
    disconnectIfUnused(currentSocket);
  };
};

// --------------------------------------------------
// SUBSCRIBE TO LIVE KLINE UPDATES
// --------------------------------------------------

export const subscribeLiveKline = (
  symbol: string,
  interval: KlineInterval,
  listener: KlineListener
) => {
  const normalizedSymbol = symbol.toUpperCase();

  const key =
    `${normalizedSymbol}|${interval}`;

  if (!klineListeners.has(key)) {
    klineListeners.set(key, new Set());
  }

  const listeners = klineListeners.get(key)!;

  const isFirstListener = listeners.size === 0;

  listeners.add(listener);

  const currentSocket = connect();

  // Subscribe immediately if already connected.
  if (
    currentSocket?.connected &&
    isFirstListener
  ) {
    currentSocket.emit(
      "market:subscribe-kline",
      {
        symbol: normalizedSymbol,
        interval,
      }
    );
  }

  return () => {
    listeners.delete(listener);

    if (listeners.size === 0) {
      klineListeners.delete(key);

      if (currentSocket?.connected) {
        currentSocket.emit(
          "market:unsubscribe-kline",
          {
            symbol: normalizedSymbol,
            interval,
          }
        );
      }
    }

    disconnectIfUnused(currentSocket);
  };
};

// --------------------------------------------------
// SUBSCRIBE TO PRICE ALERT NOTIFICATIONS
// --------------------------------------------------

export const subscribeAlertTriggered = (
  listener: AlertListener
) => {
  alertListeners.add(listener);

  const currentSocket = connect();

  console.log(
    "Alert notification listener registered."
  );

  return () => {
    alertListeners.delete(listener);

    disconnectIfUnused(currentSocket);
  };
};

// --------------------------------------------------
// REACT HOOK FOR LIVE MARKET PRICES
// --------------------------------------------------

export const useLiveMarket = () => {
  const [livePrices, setLivePrices] =
    useState<LiveTicker[]>([]);

  const [liveStatus, setLiveStatus] =
    useState<LiveStatus>("connecting");

  useEffect(() => {
    return subscribeLiveMarket(
      (nextPrices, nextStatus) => {
        setLivePrices(nextPrices);
        setLiveStatus(nextStatus);
      }
    );
  }, []);

  return {
    livePrices,
    liveStatus,
  };
};
