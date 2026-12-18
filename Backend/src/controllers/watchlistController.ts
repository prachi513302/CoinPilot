
import type { Response } from "express";

import Watchlist from "../models/Watchlist.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { getBodyObject, getParamString } from "../utils/requestHelpers.js";

// Validate Binance trading pair
const isValidSymbol = (symbol: unknown): symbol is string => {
  return (
    typeof symbol === "string" &&
    /^[A-Z0-9]{5,20}$/.test(symbol.trim().toUpperCase())
  );
};

// GET USER WATCHLIST
export const getWatchlist = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user!.userId;

    const watchlist = await Watchlist.findOneAndUpdate(
      { userId },
      { $setOnInsert: { symbols: [] } },
      {
        returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Watchlist fetched successfully.",
      data: watchlist,
    });
  } catch (error) {
    console.error("Get watchlist error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch watchlist.",
    });
  }
};

// ADD SYMBOL TO WATCHLIST
export const addWatchlistSymbol = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user!.userId;
    const body = getBodyObject(req.body);
    const symbol = body?.symbol;

    if (!isValidSymbol(symbol)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid trading pair, e.g. BTCUSDT.",
      });
    }

    const normalizedSymbol = symbol.trim().toUpperCase();

    const watchlist = await Watchlist.findOneAndUpdate(
      { userId },
      {
        $addToSet: { symbols: normalizedSymbol },
        $setOnInsert: {},
      },
      {
         returnDocument: "after",
        upsert: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );

    if (!watchlist.symbols.includes(normalizedSymbol)) {
      return res.status(409).json({
        success: false,
        message: "Symbol could not be added.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Symbol added to watchlist successfully.",
      data: watchlist,
    });
  } catch (error) {
    console.error("Add watchlist symbol error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to add symbol to watchlist.",
    });
  }
};

// REMOVE SYMBOL FROM WATCHLIST
export const removeWatchlistSymbol = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user!.userId;
    const symbol = getParamString(req.params.symbol);

    if (!isValidSymbol(symbol)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid trading pair.",
      });
    }

    const normalizedSymbol = symbol.trim().toUpperCase();

    const watchlist = await Watchlist.findOneAndUpdate(
      { userId },
      { $pull: { symbols: normalizedSymbol } },
      { new: true }
    );

    if (!watchlist) {
      return res.status(404).json({
        success: false,
        message: "Watchlist not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Symbol removed from watchlist successfully.",
      data: watchlist,
    });
  } catch (error) {
    console.error("Remove watchlist symbol error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to remove symbol.",
    });
  }
};

// REORDER WATCHLIST SYMBOLS
export const reorderWatchlist = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user!.userId;
    const body = getBodyObject(req.body);
    const symbols = body?.symbols;

    if (
      !Array.isArray(symbols) ||
      !symbols.every(isValidSymbol) ||
      new Set(symbols.map((s: string) => s.trim().toUpperCase())).size !==
        symbols.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid array of unique trading pairs.",
      });
    }

    const normalizedSymbols = symbols.map((s: string) =>
      s.trim().toUpperCase()
    );

    const watchlist = await Watchlist.findOne({ userId });

    if (!watchlist) {
      return res.status(404).json({
        success: false,
        message: "Watchlist not found.",
      });
    }

    const existingSymbols = watchlist.symbols;

    const sameSymbols =
      existingSymbols.length === normalizedSymbols.length &&
      existingSymbols.every((symbol) =>
        normalizedSymbols.includes(symbol)
      );

    if (!sameSymbols) {
      return res.status(400).json({
        success: false,
        message: "Reordering must contain exactly the existing symbols.",
      });
    }

    watchlist.symbols = normalizedSymbols;
    await watchlist.save();

    return res.status(200).json({
      success: true,
      message: "Watchlist reordered successfully.",
      data: watchlist,
    });
  } catch (error) {
    console.error("Reorder watchlist error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to reorder watchlist.",
    });
  }
};
