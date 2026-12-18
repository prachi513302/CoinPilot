
import "./config/env.js";

import http from "node:http";
import mongoose from "mongoose";
import { Server } from "socket.io";

import { createApp } from "./app.js";
import { getAllowedOrigins, getCorsOriginOption } from "./config/cors.js";
import {
  DEFAULT_SCANNER_INTERVAL,
  SUPPORTED_SYMBOLS,
} from "./config/supportedSymbols.js";
import { setSocketServer } from "./services/socketService.js";
import { verifyAuthToken, type AuthTokenPayload } from "./utils/jwt.js";

import {
  connectBinanceWebSocket,
  klineEvents,
  stopBinanceWebSocket,
  subscribeKlineStream,
  unsubscribeKlineStream,
  type LiveKlineUpdate,
} from "./services/binanceWebSocketService.js";

import { startAlertEvaluator } from "./services/alertEvaluatorService.js";

import {
  ensureKlinesCached,
  getAllMarketPrices,
  marketEvents,
  updateMarketPrice,
  type MarketPrice,
} from "./services/marketDataService.js";

import { getCryptoTicker } from "./services/binanceService.js";

// --------------------------------------------------
// APP CONFIGURATION
// --------------------------------------------------

const app = createApp();

const PORT = Number(process.env.PORT) || 5000;

const ALLOWED_ORIGINS = getAllowedOrigins();

// --------------------------------------------------
// HTTP SERVER
// --------------------------------------------------

const server = http.createServer(app);

// --------------------------------------------------
// SOCKET.IO SERVER
// --------------------------------------------------

const io = new Server(server, {
  cors: {
    origin: getCorsOriginOption(),
    methods: ["GET", "POST"],
    credentials: true,
  },
  transports: ["polling", "websocket"],
});

// Make Socket.IO available to other backend services.
setSocketServer(io);

// --------------------------------------------------
// SOCKET.IO JWT AUTHENTICATION
// --------------------------------------------------

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string" || !token.trim()) {
      // Allow public market-data viewers without a JWT; private user rooms
      // (such as price alerts) remain restricted to authenticated sockets.
      socket.data.user = undefined;
      return next();
    }

    // Store authenticated user information.
    socket.data.user = verifyAuthToken(token.trim());

    next();
  } catch (error) {
    if (error instanceof Error && error.message === "JWT_SECRET is not set") {
      return next(new Error("Authentication configuration error."));
    }

    console.error("Socket authentication failed:", error);

    next(new Error("Invalid or expired token."));
  }
});

// --------------------------------------------------
// SOCKET.IO CONNECTION
// --------------------------------------------------

io.on("connection", (socket) => {
  const user = socket.data.user as AuthTokenPayload | undefined;

  if (user?.userId) {
    // Join the authenticated user's private room.
    const userRoom = `user:${user.userId}`;
    socket.join(userRoom);

    console.log(
      `Authenticated user connected: ${user.userId}`
    );
  } else {
    console.log("Public market client connected");
  }

  console.log(
    `Socket ID: ${socket.id}`
  );

  // ----------------------------------------------
  // SEND CURRENT MARKET SNAPSHOT
  // ----------------------------------------------

  socket.emit(
    "market:snapshot",
    getAllMarketPrices()
  );

  // ----------------------------------------------
  // SUBSCRIBE TO LIVE BINANCE KLINE UPDATES
  // ----------------------------------------------

  socket.on(
    "market:subscribe-kline",
    async (payload: {
      symbol?: string;
      interval?: string;
    }) => {
      try {
        const symbol = payload?.symbol?.toUpperCase();
        const interval = payload?.interval;

        if (!symbol || !interval) {
          socket.emit("market:error", {
            message: "Symbol and interval are required",
          });

          return;
        }

        const room = `kline:${symbol}:${interval}`;

        // Join room before subscribing to Binance.
        await socket.join(room);

        const valid = subscribeKlineStream(
          symbol,
          interval
        );

        if (!valid) {
          await socket.leave(room);

          socket.emit("market:error", {
            message: "Invalid symbol or interval",
          });

          return;
        }

        socket.emit(
          "market:subscription-confirmed",
          {
            symbol,
            interval,
          }
        );

        console.log(
          `Client ${socket.id} subscribed to ${room}`
        );
      } catch (error) {
        console.error(
          "Kline subscription error:",
          error
        );

        socket.emit("market:error", {
          message: "Unable to subscribe to Kline stream",
        });
      }
    }
  );

  // ----------------------------------------------
  // UNSUBSCRIBE FROM KLINE ROOM
  // ----------------------------------------------

  socket.on(
    "market:unsubscribe-kline",
    async (payload: {
      symbol?: string;
      interval?: string;
    }) => {
      try {
        const symbol = payload?.symbol?.toUpperCase();
        const interval = payload?.interval;

        if (!symbol || !interval) {
          return;
        }

        const room = `kline:${symbol}:${interval}`;

        await socket.leave(room);

        if ((io.sockets.adapter.rooms.get(room)?.size ?? 0) === 0) {
          unsubscribeKlineStream(symbol, interval);
        }

        console.log(
          `Client ${socket.id} left ${room}`
        );
      } catch (error) {
        console.error(
          "Kline unsubscribe error:",
          error
        );
      }
    }
  );

  // ----------------------------------------------
  // CLIENT DISCONNECTING (CLEAN UP UNUSED KLINE STREAMS)
  // ----------------------------------------------

  socket.on("disconnecting", () => {
    for (const room of socket.rooms) {
      if (!room.startsWith("kline:")) {
        continue;
      }

      const roomSize = io.sockets.adapter.rooms.get(room)?.size ?? 0;
      if (roomSize <= 1) {
        const [, symbol, interval] = room.split(":");
        if (symbol && interval) {
          unsubscribeKlineStream(symbol, interval);
        }
      }
    }
  });

  // ----------------------------------------------
  // CLIENT DISCONNECTED
  // ----------------------------------------------

  socket.on("disconnect", (reason) => {
    console.log(
      "Socket.IO client disconnected:",
      socket.id,
      reason
    );

    if (user?.userId) {
      console.log(
        `User disconnected: ${user.userId}`
      );
    }
  });
});

// --------------------------------------------------
// BROADCAST LIVE MARKET PRICE UPDATES
// --------------------------------------------------

marketEvents.on(
  "update",
  (price: MarketPrice) => {
    // Market prices are public, so broadcast to all
    // authenticated connected market clients.
    io.emit("market:price", price);
  }
);

// --------------------------------------------------
// BROADCAST LIVE KLINE UPDATES
// --------------------------------------------------

klineEvents.on(
  "update",
  (update: LiveKlineUpdate) => {
    const room = `kline:${update.symbol}:${update.interval}`;

    io.to(room).emit(
      "market:kline",
      update
    );
  }
);

// --------------------------------------------------
// SEED INITIAL MARKET PRICES
// --------------------------------------------------

const seedMarketPrices = async (): Promise<void> => {
  try {
    const tickers = await Promise.all(
      SUPPORTED_SYMBOLS.map((symbol) => getCryptoTicker(symbol))
    );

    tickers.forEach((ticker) => {
      updateMarketPrice({
        symbol: ticker.symbol,
        price: ticker.lastPrice,
        priceChange: ticker.priceChange,
        priceChangePercent: ticker.priceChangePercent,
        weightedAvgPrice: ticker.weightedAvgPrice,
        lastPrice: ticker.lastPrice,
        openPrice: ticker.openPrice,
        highPrice: ticker.highPrice,
        lowPrice: ticker.lowPrice,
        volume: ticker.volume,
        quoteVolume: ticker.quoteVolume,
        tradeCount: ticker.count,
        bidPrice: ticker.bidPrice,
        askPrice: ticker.askPrice,
      });
    });

    console.log(`Seeded ${tickers.length} market prices`);

    // Pre-hydrate scanner 1h candle cache in background
    void ensureKlinesCached(
      SUPPORTED_SYMBOLS,
      DEFAULT_SCANNER_INTERVAL,
      100
    ).catch((err) => {
      console.error("Failed to pre-hydrate candle cache:", err);
    });
  } catch (error) {
    console.error("Failed to seed market prices:", error);
  }
};

// --------------------------------------------------
// START BACKEND
// --------------------------------------------------

const start = async (): Promise<void> => {
  // Connect MongoDB.
  if (process.env.MONGO_URI) {
    try {
      await mongoose.connect(
        process.env.MONGO_URI
      );

      console.log("MongoDB connected");
    } catch (error) {
      console.error(
        "MongoDB connection failed:",
        error
      );
    }
  } else {
    console.warn(
      "MONGO_URI is missing. Auth routes need a database."
    );
  }

  // Start HTTP and Socket.IO server.
  server.listen(PORT, () => {
    console.log(
      `CoinPilot server running on port ${PORT}`
    );

    console.log(
      `Frontend allowed origin(s): ${ALLOWED_ORIGINS.join(", ")}`
    );

    // Start price alert evaluation.
    startAlertEvaluator();

    // Connect to Binance WebSocket.
    connectBinanceWebSocket();

    // Fetch initial market prices.
    void seedMarketPrices();
  });
};

void start();

const shutdown = async (): Promise<void> => {
  stopBinanceWebSocket();
  io.close();
  server.close();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
