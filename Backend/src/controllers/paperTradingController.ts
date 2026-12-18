
import type { Request, Response } from "express";
import mongoose from "mongoose";

import PaperWallet, {
  INITIAL_PAPER_BALANCE,
  type IPaperPosition,
} from "../models/PaperWallet.js";

import PaperTrade from "../models/PaperTrade.js";

import { getCryptoTicker } from "../services/binanceService.js";
import { getBodyObject } from "../utils/requestHelpers.js";

// --------------------------------------------------
// CONFIGURATION
// --------------------------------------------------

const PAPER_TRADING_FEE_RATE = 0.001; // 0.1%

const roundAmount = (value: number): number => {
  return Number(value.toFixed(8));
};

interface PaperTradeExecutionResult {
  wallet: unknown;
  trade: unknown;
}

// --------------------------------------------------
// ERROR HANDLING
// --------------------------------------------------

class PaperTradingError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "PaperTradingError";
    this.statusCode = statusCode;
  }
}

// --------------------------------------------------
// GET AUTHENTICATED USER ID
// --------------------------------------------------

const getUserId = (req: Request): string => {
  const userId = req.user?.userId;

  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw new PaperTradingError("Authentication required.", 401);
  }

  return userId;
};

// --------------------------------------------------
// CREATE OR GET USER WALLET
// --------------------------------------------------

const getOrCreateWallet = async (
  userId: string,
  session?: mongoose.ClientSession
) => {
  return PaperWallet.findOneAndUpdate(
    { userId },
    {
      $setOnInsert: {
        userId,
        balance: INITIAL_PAPER_BALANCE,
        positions: [],
      },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session,
    }
  );
};

// --------------------------------------------------
// GET PAPER WALLET
// --------------------------------------------------

export const getPaperWallet = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const wallet = await getOrCreateWallet(userId);

    res.status(200).json({
      success: true,
      message: "Paper wallet retrieved successfully.",
      wallet,
    });
  } catch (error) {
    console.error("Get paper wallet error:", error);

    const statusCode =
      error instanceof PaperTradingError
        ? error.statusCode
        : 500;

    res.status(statusCode).json({
      success: false,
      message:
        error instanceof PaperTradingError
          ? error.message
          : "Unable to retrieve paper wallet.",
    });
  }
};

// --------------------------------------------------
// EXECUTE PAPER BUY / SELL TRADE
// --------------------------------------------------

export const executePaperTrade = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = getUserId(req);
    const body = getBodyObject(req.body);

    if (!body) {
      throw new PaperTradingError("Invalid trade payload.");
    }

    const symbol =
      typeof body.symbol === "string"
        ? body.symbol.trim().toUpperCase()
        : "";

    const side = body.side;
    const quantity = Number(body.quantity);

    // ----------------------------------------------
    // VALIDATE INPUT
    // ----------------------------------------------

    if (!/^[A-Z0-9]{2,15}USDT$/.test(symbol)) {
      throw new PaperTradingError(
        "Invalid cryptocurrency symbol."
      );
    }

    if (side !== "buy" && side !== "sell") {
      throw new PaperTradingError(
        "Trade side must be buy or sell."
      );
    }

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      roundAmount(quantity) <= 0
    ) {
      throw new PaperTradingError(
        "Quantity must be a positive number."
      );
    }

    // ----------------------------------------------
    // FETCH CURRENT BINANCE PRICE
    // ----------------------------------------------

    let marketTicker;

    try {
      marketTicker = await getCryptoTicker(symbol);
    } catch (error) {
      console.error("Paper trade price fetch error:", error);

      throw new PaperTradingError(
        "Unable to fetch the current market price. Please try again.",
        503
      );
    }

    const price = Number(marketTicker.lastPrice);

    if (!Number.isFinite(price) || price <= 0) {
      throw new PaperTradingError(
        "Invalid market price received.",
        503
      );
    }

    // ----------------------------------------------
    // CALCULATE TRADE AMOUNTS
    // ----------------------------------------------

    const tradeQuantity = roundAmount(quantity);
    const total = roundAmount(tradeQuantity * price);
    const fee = roundAmount(
      total * PAPER_TRADING_FEE_RATE
    );

    if (
      !Number.isFinite(total) ||
      !Number.isFinite(fee) ||
      total <= 0
    ) {
      throw new PaperTradingError(
        "Invalid trade amount."
      );
    }

    const session = await mongoose.startSession();

    // Use an object holder because TypeScript does not
    // track assignments made inside async callbacks.
    const result: {
      current: PaperTradeExecutionResult | null;
    } = {
      current: null,
    };

    try {
      // --------------------------------------------
      // MONGODB ATOMIC TRANSACTION
      // --------------------------------------------

      await session.withTransaction(async () => {
        const wallet = await getOrCreateWallet(
          userId,
          session
        );

        if (!wallet) {
          throw new PaperTradingError(
            "Unable to initialize paper wallet.",
            500
          );
        }

        let realizedPnl = 0;

        // ------------------------------------------
        // BUY
        // ------------------------------------------

        if (side === "buy") {
          const requiredAmount = roundAmount(
            total + fee
          );

          if (wallet.balance < requiredAmount) {
            throw new PaperTradingError(
              `Insufficient virtual balance. Required: ${requiredAmount.toFixed(8)} USDT, Available: ${wallet.balance.toFixed(8)} USDT.`
            );
          }

          const existingPosition = wallet.positions.find(
            (position: IPaperPosition) =>
              position.symbol === symbol
          );

          if (existingPosition) {
            const previousQuantity =
              existingPosition.quantity;

            const newQuantity = roundAmount(
              previousQuantity + tradeQuantity
            );

            const previousCost =
              previousQuantity *
              existingPosition.averageBuyPrice;

            const newCost =
              previousCost + total + fee;

            existingPosition.quantity = newQuantity;

            existingPosition.averageBuyPrice =
              roundAmount(newCost / newQuantity);
          } else {
            wallet.positions.push({
              symbol,
              quantity: tradeQuantity,
              averageBuyPrice: roundAmount(
                (total + fee) / tradeQuantity
              ),
            });
          }

          wallet.balance = roundAmount(
            wallet.balance - requiredAmount
          );
        }

        // ------------------------------------------
        // SELL
        // ------------------------------------------

        if (side === "sell") {
          const existingPosition = wallet.positions.find(
            (position: IPaperPosition) =>
              position.symbol === symbol
          );

          if (
            !existingPosition ||
            existingPosition.quantity < tradeQuantity
          ) {
            throw new PaperTradingError(
              "Insufficient cryptocurrency holdings to complete this sell order."
            );
          }

          const availableQuantity =
            existingPosition.quantity;

          const averageBuyPrice =
            existingPosition.averageBuyPrice;

          const netProceeds = roundAmount(
            total - fee
          );

          if (netProceeds < 0) {
            throw new PaperTradingError(
              "Invalid sell proceeds."
            );
          }

          // Realized P/L includes the sell fee.
          realizedPnl = roundAmount(
            netProceeds -
              tradeQuantity * averageBuyPrice
          );

          const remainingQuantity = roundAmount(
            availableQuantity - tradeQuantity
          );

          if (remainingQuantity <= 0) {
            wallet.positions = wallet.positions.filter(
              (position: IPaperPosition) =>
                position.symbol !== symbol
            );
          } else {
            existingPosition.quantity =
              remainingQuantity;
          }

          wallet.balance = roundAmount(
            wallet.balance + netProceeds
          );
        }

        // ------------------------------------------
        // SAVE WALLET
        // ------------------------------------------

        await wallet.save({ session });

        // ------------------------------------------
        // SAVE TRADE HISTORY
        // ------------------------------------------

        const [trade] = await PaperTrade.create(
          [
            {
              userId: wallet.userId,
              walletId: wallet._id,
              symbol,
              side,
              quantity: tradeQuantity,
              price,
              total,
              fee,
              realizedPnl,
              balanceAfter: wallet.balance,
              executedAt: new Date(),
            },
          ],
          { session }
        );

        // Store transaction result.
        result.current = {
          wallet: wallet.toObject(),
          trade: trade.toObject(),
        };
      });
    } finally {
      await session.endSession();
    }

    // ----------------------------------------------
    // VERIFY RESULT
    // ----------------------------------------------

    const completedResult = result.current;

    if (!completedResult) {
      throw new PaperTradingError(
        "Trade execution failed.",
        500
      );
    }

    // ----------------------------------------------
    // SUCCESS RESPONSE
    // ----------------------------------------------

    res.status(201).json({
      success: true,
      message: `Paper ${side} order executed successfully.`,
      wallet: completedResult.wallet,
      trade: completedResult.trade,
    });
  } catch (error) {
    console.error("Paper trade execution error:", error);

    const statusCode =
      error instanceof PaperTradingError
        ? error.statusCode
        : 500;

    res.status(statusCode).json({
      success: false,
      message:
        error instanceof PaperTradingError
          ? error.message
          : "Unable to execute paper trade.",
    });
  }
};

// --------------------------------------------------
// GET PAPER TRADE HISTORY
// --------------------------------------------------

export const getPaperTradeHistory = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = getUserId(req);

    const page = Math.max(
      1,
      Number.parseInt(String(req.query.page ?? "1"), 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(String(req.query.limit ?? "20"), 10) || 20
      )
    );

    const skip = (page - 1) * limit;

    const [trades, total] = await Promise.all([
      PaperTrade.find({ userId })
        .sort({ executedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      PaperTrade.countDocuments({ userId }),
    ]);

    res.status(200).json({
      success: true,
      trades,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Paper trade history error:", error);

    const statusCode =
      error instanceof PaperTradingError
        ? error.statusCode
        : 500;

    res.status(statusCode).json({
      success: false,
      message:
        error instanceof PaperTradingError
          ? error.message
          : "Unable to retrieve paper trade history.",
    });
  }
};
