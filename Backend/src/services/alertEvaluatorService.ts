
import mongoose from "mongoose";
import Alert from "../models/Alert.js";
import {
  marketEvents,
  getAllMarketPrices,
  type MarketPrice,
} from "./marketDataService.js";
import { binanceEvents } from "./binanceWebSocketService.js";
import { emitToUser } from "./socketService.js";

const MAX_ALERT_HISTORY_PER_ALERT = 100;

interface CachedAlert {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  isCurrentlyTriggered: boolean;
}

const symbolQueues = new Map<string, Promise<void>>();
const activeAlertsBySymbol = new Map<string, CachedAlert[]>();
let alertCacheHydrated = false;
let cacheRefreshPromise: Promise<void> | null = null;

let isStarted = false;

export const refreshAlertCache = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 1) {
    return;
  }

  if (cacheRefreshPromise) {
    return cacheRefreshPromise;
  }

  cacheRefreshPromise = (async () => {
    try {
      const enabledAlerts = await Alert.find({ isEnabled: true })
        .select("_id userId symbol condition targetPrice isCurrentlyTriggered")
        .lean<CachedAlert[]>();

      activeAlertsBySymbol.clear();
      for (const alert of enabledAlerts) {
        const sym = alert.symbol.toUpperCase();
        const list = activeAlertsBySymbol.get(sym);
        if (list) {
          list.push(alert);
        } else {
          activeAlertsBySymbol.set(sym, [alert]);
        }
      }
      alertCacheHydrated = true;
    } finally {
      cacheRefreshPromise = null;
    }
  })();

  return cacheRefreshPromise;
};

export const invalidateAlertCache = (symbol?: string): void => {
  if (symbol) {
    const sym = symbol.toUpperCase();
    activeAlertsBySymbol.delete(sym);
  } else {
    activeAlertsBySymbol.clear();
  }
  alertCacheHydrated = false;
};

const evaluateAlerts = async (
  marketPrice: MarketPrice
): Promise<void> => {
  const symbol = marketPrice.symbol.toUpperCase();
  const currentPrice = Number(marketPrice.price);

  if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
    return;
  }

  try {
    if (!alertCacheHydrated) {
      await refreshAlertCache();
    }

    const alerts = activeAlertsBySymbol.get(symbol);
    if (!alerts || alerts.length === 0) {
      return;
    }

    for (const alert of alerts) {
      const conditionMet =
        alert.condition === "above"
          ? currentPrice >= alert.targetPrice
          : currentPrice <= alert.targetPrice;

      if (!conditionMet) {
        // Price has returned to the other side of the target.
        // Reset only when it was actually triggered.
        if (alert.isCurrentlyTriggered) {
          alert.isCurrentlyTriggered = false;
          await Alert.updateOne(
            {
              _id: alert._id,
              isEnabled: true,
              isCurrentlyTriggered: true,
            },
            {
              $set: {
                isCurrentlyTriggered: false,
              },
            }
          );
        }

        continue;
      }

      if (alert.isCurrentlyTriggered) {
        continue;
      }

      // Atomically trigger only once and cap embedded history to prevent unbounded doc growth.
      alert.isCurrentlyTriggered = true;
      const triggeredAt = new Date();
      const result = await Alert.updateOne(
        {
          _id: alert._id,
          isEnabled: true,
          isCurrentlyTriggered: false,
        },
        {
          $set: {
            isCurrentlyTriggered: true,
          },
          $push: {
            history: {
              $each: [
                {
                  triggeredPrice: currentPrice,
                  triggeredAt,
                },
              ],
              $slice: -MAX_ALERT_HISTORY_PER_ALERT,
            },
          },
        }
      );

      if (result.modifiedCount > 0) {
        console.log(
          `ALERT TRIGGERED: ${symbol} ${alert.condition} ${alert.targetPrice}. Current price: ${currentPrice}`
        );

        // Send a private real-time notification to the alert owner only.
        emitToUser(alert.userId.toString(), "alert:triggered", {
          alertId: alert._id.toString(),
          symbol,
          condition: alert.condition,
          targetPrice: alert.targetPrice,
          triggeredPrice: currentPrice,
          triggeredAt: triggeredAt.toISOString(),
        });
      }
    }
  } catch (error) {
    console.error(
      `Alert evaluation failed for ${symbol}:`,
      error
    );
  }
};

const handlePriceUpdate = (marketPrice: MarketPrice): void => {
  const symbol = marketPrice.symbol.toUpperCase();

  // Queue evaluations per symbol to avoid race conditions when many updates arrive.
  const previousTask =
    symbolQueues.get(symbol) ?? Promise.resolve();

  const nextTask = previousTask
    .then(() => evaluateAlerts(marketPrice))
    .catch((error) => {
      console.error("Alert queue error:", error);
    });

  symbolQueues.set(symbol, nextTask);
};

const evaluateCachedPrices = (): void => {
  const cachedPrices = getAllMarketPrices();

  if (cachedPrices.length === 0) {
    console.log("Alert Evaluator: no cached prices to evaluate yet.");
    return;
  }

  console.log(
    `Alert Evaluator: evaluating ${cachedPrices.length} cached market price(s).`
  );

  for (const price of cachedPrices) {
    handlePriceUpdate(price);
  }
};

export const startAlertEvaluator = (): void => {
  if (isStarted) {
    console.log("Alert Evaluator already initialized.");
    return;
  }

  isStarted = true;

  // Listen to ongoing market price updates (Binance -> marketDataService -> here).
  marketEvents.on("update", handlePriceUpdate);

  // When Binance reconnects, re-evaluate alerts using the latest cached prices.
  // The listener is registered once because startAlertEvaluator() is guarded.
  binanceEvents.on("reconnected", () => {
    console.log(
      "Binance reconnected. Re-evaluating alerts using cached market prices."
    );
    evaluateCachedPrices();
  });

  console.log("Alert Evaluator started successfully.");

  // Evaluate prices that are already cached right now (do not wait for next tick).
  void refreshAlertCache().then(() => {
    evaluateCachedPrices();
  });
};
