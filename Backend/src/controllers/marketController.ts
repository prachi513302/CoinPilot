
import type { Request, Response } from "express";

import { isSupportedMarketInterval } from "../config/supportedSymbols.js";
import {
  getCryptoPrice,
  getCryptoTicker,
  getCryptoKlines,
} from "../services/binanceService.js";

import {
  getAllMarketPrices,
  getMarketPrice as getStoredMarketPrice,
} from "../services/marketDataService.js";

// Get cryptocurrency price using Binance REST API
export const getMarketPrice = async (
  req: Request<{ symbol: string }>,
  res: Response
): Promise<void> => {
  try {
    const symbol = req.params.symbol;

    if (!symbol || !/^[A-Z0-9]+$/i.test(symbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol",
      });
      return;
    }

    const price = await getCryptoPrice(symbol.toUpperCase());

    res.status(200).json({
      success: true,
      message: "Market price fetched successfully",
      data: price,
    });
  } catch (error) {
    console.error("Get market price error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch market price",
    });
  }
};

// Get cryptocurrency ticker using Binance REST API
export const getMarketTicker = async (
  req: Request<{ symbol: string }>,
  res: Response
): Promise<void> => {
  try {
    const symbol = req.params.symbol;

    if (!symbol || !/^[A-Z0-9]+$/i.test(symbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol",
      });
      return;
    }

    const ticker = await getCryptoTicker(symbol.toUpperCase());

    res.status(200).json({
      success: true,
      message: "Market ticker fetched successfully",
      data: ticker,
    });
  } catch (error) {
    console.error("Get market ticker error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch market ticker",
    });
  }
};

// Get cryptocurrency candlestick data using Binance REST API
export const getMarketKlines = async (
  req: Request<
    { symbol: string },
    unknown,
    unknown,
    { interval?: string; limit?: string }
  >,
  res: Response
): Promise<void> => {
  try {
    const symbol = req.params.symbol;
    const interval = req.query.interval ?? "1d";
    const limit = req.query.limit ?? "30";

    if (!symbol || !/^[A-Z0-9]+$/i.test(symbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol",
      });
      return;
    }

    if (!isSupportedMarketInterval(interval)) {
      res.status(400).json({
        success: false,
        message: "Invalid candle interval",
      });
      return;
    }

    const parsedLimit = Number(limit);

    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 1000
    ) {
      res.status(400).json({
        success: false,
        message: "Limit must be between 1 and 1000",
      });
      return;
    }

    const klines = await getCryptoKlines(
      symbol.toUpperCase(),
      interval,
      parsedLimit
    );

    res.status(200).json({
      success: true,
      message: "Market klines fetched successfully",
      data: klines,
    });
  } catch (error) {
    console.error("Get market klines error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch market klines",
    });
  }
};

// Get all live cryptocurrency prices stored from Binance WebSocket
export const getLiveMarketPrices = (
  _req: Request,
  res: Response
): void => {
  try {
    const prices = getAllMarketPrices();

    res.status(200).json({
      success: true,
      message: "Live market prices fetched successfully",
      data: prices,
    });
  } catch (error) {
    console.error("Get live market prices error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch live market prices",
    });
  }
};

// Get one live cryptocurrency price stored from Binance WebSocket
export const getLiveMarketPrice = (
  req: Request<{ symbol: string }>,
  res: Response
): void => {
  try {
    const symbol = req.params.symbol;

    if (!symbol || !/^[A-Z0-9]+$/i.test(symbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol",
      });
      return;
    }

    const price = getStoredMarketPrice(symbol.toUpperCase());

    if (!price) {
      res.status(404).json({
        success: false,
        message: "Live price not available yet",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Live market price fetched successfully",
      data: price,
    });
  } catch (error) {
    console.error("Get live market price error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch live market price",
    });
  }
};
