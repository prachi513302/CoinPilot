
import { Request, Response } from "express";
import {
  isSupportedBinanceInterval,
  isValidSymbolFormat,
} from "../config/supportedSymbols.js";
import { getCryptoKlines } from "../services/binanceService.js";
import { calculateIndicators } from "../services/technicalIndicatorService.js";

export const getTechnicalIndicators = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const symbol =
      typeof req.query.symbol === "string"
        ? req.query.symbol.trim().toUpperCase()
        : "BTCUSDT";

    const interval =
      typeof req.query.interval === "string"
        ? req.query.interval
        : "1d";

    const limit =
      typeof req.query.limit === "string"
        ? Number(req.query.limit)
        : 100;

    const period =
      typeof req.query.period === "string"
        ? Number(req.query.period)
        : 14;

    if (!isValidSymbolFormat(symbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol.",
      });
      return;
    }

    if (!isSupportedBinanceInterval(interval)) {
      res.status(400).json({
        success: false,
        message: "Invalid candle interval.",
      });
      return;
    }

    if (
      !Number.isInteger(limit) ||
      limit < 2 ||
      limit > 1000
    ) {
      res.status(400).json({
        success: false,
        message: "Limit must be between 2 and 1000.",
      });
      return;
    }

    if (
      !Number.isInteger(period) ||
      period < 2 ||
      period > 200
    ) {
      res.status(400).json({
        success: false,
        message: "Indicator period must be an integer between 2 and 200.",
      });
      return;
    }

    const candles = await getCryptoKlines(
      symbol,
      interval,
      limit
    );

    const indicators = calculateIndicators(
      candles.map((candle) => ({
        openTime: candle.openTime,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
        closeTime: candle.closeTime,
      })),
      period
    );

    res.status(200).json({
      success: true,
      message: "Technical indicators calculated successfully.",
      data: {
        symbol,
        interval,
        period,
        candleCount: candles.length,
        latestPrice: candles[candles.length - 1]?.close ?? null,
        indicators,
      },
    });
  } catch (error) {
    console.error("Technical indicator error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to calculate technical indicators.",
    });
  }
};
