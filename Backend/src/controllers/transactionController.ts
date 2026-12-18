
import mongoose from "mongoose";
import type { Response } from "express";
import { getMarketPrice } from "../services/marketDataService.js";
import Transaction from "../models/Transaction.js";
import Portfolio from "../models/Portfolio.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import type { ApiResponse } from "../types/apiResponse.js";
import {
  calculateHoldings,
  HoldingCalculationError,
} from "../services/holdingCalculationService.js";
import { getUsdtToInrRate } from "../services/currencyConversionService.js";
import { getBodyObject, getParamString } from "../utils/requestHelpers.js";

// Validate MongoDB ObjectId
const isValidObjectId = (id: string): boolean => {
  return mongoose.Types.ObjectId.isValid(id);
};

// Validate positive numbers
const isPositiveNumber = (value: unknown): value is number => {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0
  );
};

// Validate non-negative numbers
const isNonNegativeNumber = (value: unknown): value is number => {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
  );
};

// Add Transaction
export const addTransaction = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const body = getBodyObject(req.body);

    if (!body) {
      res.status(400).json({
        success: false,
        message: "Invalid transaction payload.",
      } satisfies ApiResponse<null>);
      return;
    }

    const {
      portfolioId,
      symbol,
      side,
      quantity,
      price,
      fee,
      transactedAt,
    } = body;

    if (
      !portfolioId ||
      typeof portfolioId !== "string" ||
      !symbol ||
      typeof symbol !== "string" ||
      !side ||
      quantity === undefined ||
      price === undefined
    ) {
      res.status(400).json({
        success: false,
        message: "Portfolio, symbol, side, quantity and price are required.",
      } satisfies ApiResponse<null>);
      return;
    }

    if (!isValidObjectId(portfolioId)) {
      res.status(400).json({
        success: false,
        message: "Invalid portfolio ID.",
      } satisfies ApiResponse<null>);
      return;
    }

    const normalizedSymbol = symbol.trim().toUpperCase();

    if (!/^[A-Z0-9]+$/.test(normalizedSymbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol.",
      } satisfies ApiResponse<null>);
      return;
    }

    if (side !== "buy" && side !== "sell") {
      res.status(400).json({
        success: false,
        message: "Transaction side must be buy or sell.",
      } satisfies ApiResponse<null>);
      return;
    }

    if (!isPositiveNumber(quantity) || !isPositiveNumber(price)) {
      res.status(400).json({
        success: false,
        message: "Quantity and price must be greater than zero.",
      } satisfies ApiResponse<null>);
      return;
    }

    const transactionFee = fee === undefined ? 0 : fee;

    if (!isNonNegativeNumber(transactionFee)) {
      res.status(400).json({
        success: false,
        message: "Fee must be a non-negative number.",
      } satisfies ApiResponse<null>);
      return;
    }

    let transactionDate: Date | undefined;

    if (transactedAt !== undefined) {
      if (typeof transactedAt !== "string") {
        res.status(400).json({
          success: false,
          message: "Invalid transaction date.",
        } satisfies ApiResponse<null>);
        return;
      }

      transactionDate = new Date(transactedAt);

      if (Number.isNaN(transactionDate.getTime())) {
        res.status(400).json({
          success: false,
          message: "Invalid transaction date.",
        } satisfies ApiResponse<null>);
        return;
      }
    }

    // Verify portfolio ownership
    const portfolio = await Portfolio.findOne({
      _id: portfolioId,
      userId,
    });

    if (!portfolio) {
      res.status(404).json({
        success: false,
        message: "Portfolio not found or access denied.",
      } satisfies ApiResponse<null>);
      return;
    }

    const transaction = await Transaction.create({
      userId,
      portfolioId,
      symbol: normalizedSymbol,
      side,
      quantity,
      price,
      fee: transactionFee,
      ...(transactionDate && { transactedAt: transactionDate }),
    });

    res.status(201).json({
      success: true,
      message: "Transaction added successfully.",
      data: transaction,
    } satisfies ApiResponse<typeof transaction>);
  } catch (error) {
    console.error("Add transaction error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add transaction.",
    } satisfies ApiResponse<null>);
  }
};

// Get All Transactions
export const getTransactions = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!.userId;

    const { portfolioId, symbol } = req.query;

    const filter: {
      userId: string;
      portfolioId?: string;
      symbol?: string;
    } = { userId };

    if (portfolioId !== undefined) {
      if (
        typeof portfolioId !== "string" ||
        !isValidObjectId(portfolioId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid portfolio ID.",
        } satisfies ApiResponse<null>);
        return;
      }

      // Ensure portfolio belongs to logged-in user
      const portfolio = await Portfolio.findOne({
        _id: portfolioId,
        userId,
      });

      if (!portfolio) {
        res.status(404).json({
          success: false,
          message: "Portfolio not found or access denied.",
        } satisfies ApiResponse<null>);
        return;
      }

      filter.portfolioId = portfolioId;
    }

    if (symbol !== undefined) {
      if (typeof symbol !== "string" || !/^[A-Za-z0-9]+$/.test(symbol)) {
        res.status(400).json({
          success: false,
          message: "Invalid cryptocurrency symbol.",
        } satisfies ApiResponse<null>);
        return;
      }

      filter.symbol = symbol.toUpperCase();
    }

    const transactions = await Transaction.find(filter)
      .sort({
        transactedAt: -1,
      })
      .lean();

    res.status(200).json({
      success: true,
      message: "Transactions fetched successfully.",
      data: transactions,
    } satisfies ApiResponse<typeof transactions>);
  } catch (error) {
    console.error("Get transactions error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch transactions.",
    } satisfies ApiResponse<null>);
  }
};

// Update Transaction
export const updateTransaction = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const transactionId = getParamString(req.params.id) ?? "";

    if (!isValidObjectId(transactionId)) {
      res.status(400).json({
        success: false,
        message: "Invalid transaction ID.",
      } satisfies ApiResponse<null>);
      return;
    }

    const body = getBodyObject(req.body);

    if (!body) {
      res.status(400).json({
        success: false,
        message: "Provide valid transaction fields to update.",
      } satisfies ApiResponse<null>);
      return;
    }

    const transaction = await Transaction.findOne({
      _id: transactionId,
      userId,
    });

    if (!transaction) {
      res.status(404).json({
        success: false,
        message: "Transaction not found or access denied.",
      } satisfies ApiResponse<null>);
      return;
    }

    const allowedFields = [
      "portfolioId",
      "symbol",
      "side",
      "quantity",
      "price",
      "fee",
      "transactedAt",
    ];

    const suppliedFields = Object.keys(body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
      res.status(400).json({
        success: false,
        message: "Provide valid transaction fields to update.",
      } satisfies ApiResponse<null>);
      return;
    }

    if (body.portfolioId !== undefined) {
      if (
        typeof body.portfolioId !== "string" ||
        !isValidObjectId(body.portfolioId)
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid portfolio ID.",
        } satisfies ApiResponse<null>);
        return;
      }

      const portfolio = await Portfolio.findOne({
        _id: body.portfolioId,
        userId,
      });

      if (!portfolio) {
        res.status(404).json({
          success: false,
          message: "Portfolio not found or access denied.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.portfolioId = new mongoose.Types.ObjectId(
        body.portfolioId
      );
    }

    if (body.symbol !== undefined) {
      if (
        typeof body.symbol !== "string" ||
        !/^[A-Za-z0-9]+$/.test(body.symbol.trim())
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid cryptocurrency symbol.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.symbol = body.symbol.trim().toUpperCase();
    }

    if (body.side !== undefined) {
      if (body.side !== "buy" && body.side !== "sell") {
        res.status(400).json({
          success: false,
          message: "Transaction side must be buy or sell.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.side = body.side;
    }

    if (body.quantity !== undefined) {
      if (!isPositiveNumber(body.quantity)) {
        res.status(400).json({
          success: false,
          message: "Quantity must be greater than zero.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.quantity = body.quantity;
    }

    if (body.price !== undefined) {
      if (!isPositiveNumber(body.price)) {
        res.status(400).json({
          success: false,
          message: "Price must be greater than zero.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.price = body.price;
    }

    if (body.fee !== undefined) {
      if (!isNonNegativeNumber(body.fee)) {
        res.status(400).json({
          success: false,
          message: "Fee cannot be negative.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.fee = body.fee;
    }

    if (body.transactedAt !== undefined) {
      if (typeof body.transactedAt !== "string") {
        res.status(400).json({
          success: false,
          message: "Invalid transaction date.",
        } satisfies ApiResponse<null>);
        return;
      }

      const date = new Date(body.transactedAt);

      if (Number.isNaN(date.getTime())) {
        res.status(400).json({
          success: false,
          message: "Invalid transaction date.",
        } satisfies ApiResponse<null>);
        return;
      }

      transaction.transactedAt = date;
    }

    await transaction.save();

    res.status(200).json({
      success: true,
      message: "Transaction updated successfully.",
      data: transaction,
    } satisfies ApiResponse<typeof transaction>);
  } catch (error) {
    console.error("Update transaction error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update transaction.",
    } satisfies ApiResponse<null>);
  }
};

// Delete Transaction
export const deleteTransaction = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const transactionId = String(req.params.id ?? "");

    if (!isValidObjectId(transactionId)) {
      res.status(400).json({
        success: false,
        message: "Invalid transaction ID.",
      } satisfies ApiResponse<null>);
      return;
    }

    const transaction = await Transaction.findOneAndDelete({
      _id: transactionId,
      userId,
    });

    if (!transaction) {
      res.status(404).json({
        success: false,
        message: "Transaction not found or access denied.",
      } satisfies ApiResponse<null>);
      return;
    }

    res.status(200).json({
      success: true,
      message: "Transaction deleted successfully.",
      data: transaction,
    } satisfies ApiResponse<typeof transaction>);
  } catch (error) {
    console.error("Delete transaction error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete transaction.",
    } satisfies ApiResponse<null>);
  }
};



export const getHoldings = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user!.userId;

    // Fetch user's transactions
    const transactions = await Transaction.find({ userId })
      .sort({ transactedAt: 1 })
      .lean();

    // Calculate holdings using INR purchase prices and fees
    const calculationInput = transactions.map((transaction) => ({
      symbol: transaction.symbol,
      side: transaction.side,
      quantity: transaction.quantity,
      price: transaction.price,
      fee: transaction.fee,
      transactedAt: transaction.transactedAt,
    }));

    const holdings = calculateHoldings(calculationInput);

    // Fetch USDT to INR conversion rate
    let usdtInrRate: number | null = null;
    let conversionRateUpdatedAt: Date | null = null;

    try {
      const conversion = await getUsdtToInrRate();

      usdtInrRate = conversion.rate;
      conversionRateUpdatedAt = conversion.updatedAt;
    } catch (error) {
      console.error("Currency conversion error:", error);
    }

    // Convert Binance prices from USDT to INR
    const updatedHoldings = holdings.map((holding) => {
      const symbol = holding.symbol.toUpperCase();

      const marketSymbol = symbol.endsWith("USDT")
        ? symbol
        : `${symbol}USDT`;

      const marketPrice = getMarketPrice(marketSymbol);

      const parsedUsdtPrice = marketPrice
        ? Number(marketPrice.lastPrice || marketPrice.price)
        : NaN;

      const usdtPriceAvailable =
        Number.isFinite(parsedUsdtPrice) && parsedUsdtPrice > 0;

      const priceAvailable =
        usdtPriceAvailable && usdtInrRate !== null;

      // Convert USDT price into INR
      const currentPrice =
        priceAvailable
          ? parsedUsdtPrice * usdtInrRate!
          : null;

      // Calculate market value in INR
      const marketValue =
        holding.remainingQuantity === 0
          ? 0
          : currentPrice !== null
            ? holding.remainingQuantity * currentPrice
            : null;

      // Calculate unrealised P&L in INR
      const unrealisedPnl =
        marketValue !== null
          ? marketValue - holding.remainingCost
          : null;

      // Calculate total P&L
      const totalPnl =
        unrealisedPnl !== null
          ? holding.realisedPnl + unrealisedPnl
          : null;

      const unrealisedPnlPercent =
        unrealisedPnl !== null && holding.remainingCost > 0
          ? (unrealisedPnl / holding.remainingCost) * 100
          : null;

      return {
        ...holding,

        // INR values
        currentPrice:
          currentPrice !== null
            ? Number(currentPrice.toFixed(2))
            : null,

        marketValue:
          marketValue !== null
            ? Number(marketValue.toFixed(2))
            : null,

        unrealisedPnl:
          unrealisedPnl !== null
            ? Number(unrealisedPnl.toFixed(2))
            : null,

        unrealisedPnlPercent:
          unrealisedPnlPercent !== null
            ? Number(unrealisedPnlPercent.toFixed(2))
            : null,

        realisedPnl: Number(holding.realisedPnl.toFixed(2)),

        totalPnl:
          totalPnl !== null
            ? Number(totalPnl.toFixed(2))
            : null,

        priceAvailable,

        // Additional conversion information
        currentPriceUsdt: usdtPriceAvailable
          ? parsedUsdtPrice
          : null,

        usdtInrRate,
        priceCurrency: "INR",

        priceUpdatedAt: marketPrice?.updatedAt ?? null,
        conversionRateUpdatedAt,
      };
    });

    return res.status(200).json({
      success: true,
      message: "Holdings calculated successfully.",
      data: updatedHoldings,
    });
  } catch (error) {
    console.error("Get holdings error:", error);

    if (error instanceof HoldingCalculationError) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to calculate holdings.",
    });
  }
};
